import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { objectIdArray } from '../../common/utils/mongo.util.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { ProjectsService } from '../projects/projects.service.js';
import { EMPLOYEE_MODEL, type Employee } from '../employees/schemas/employee.schema.js';
import type { CreateTeamDto, ListTeamsQueryDto, UpdateTeamDto } from './dto/teams.dto.js';
import { TEAM_MODEL, type Team } from './schemas/team.schema.js';

@Injectable()
export class TeamsService {
  constructor(
    @InjectModel(TEAM_MODEL) private readonly teamModel: Model<Team>,
    @InjectModel(EMPLOYEE_MODEL) private readonly employeeModel: Model<Employee>,
    private readonly projects: ProjectsService,
  ) {}

  async list(query: ListTeamsQueryDto, user: AuthenticatedUser) {
    const filter: QueryFilter<Team> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) filter.projectId = { $in: accessible };
    if (query.projectId) filter.projectId = new Types.ObjectId(query.projectId);
    if (query.status) filter.status = query.status;
    if (query.leadId) filter.leadId = new Types.ObjectId(query.leadId);
    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ name: regex }, { specialty: regex }];
    }
    const page = await paginate(this.teamModel, filter, query, {
      sort: { createdAt: -1 },
      allowedSortFields: ['createdAt', 'name', 'status'],
      transform: (doc) => serialize(doc),
    });
    return { data: page.data, meta: page.meta };
  }

  async findAll(user: AuthenticatedUser, projectId?: string) {
    const filter: QueryFilter<Team> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) filter.projectId = { $in: accessible };
    if (projectId) filter.projectId = new Types.ObjectId(projectId);
    const docs = await this.teamModel.find(filter).sort({ name: 1 }).lean();
    return docs.map((doc) => serialize(doc));
  }

  async findOne(id: string, user: AuthenticatedUser) {
    const team = await this.teamModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!team) throw BusinessException.notFound('Équipe');
    await this.projects.assertProjectAccess(user, team.projectId.toString());
    return serialize(team);
  }

  async stats(user: AuthenticatedUser) {
    const filter: QueryFilter<Team> = { deletedAt: null };
    const accessible = await this.projects.accessibleProjectIds(user);
    if (accessible) filter.projectId = { $in: accessible };
    const [total, active, inactive, members] = await Promise.all([
      this.teamModel.countDocuments(filter),
      this.teamModel.countDocuments({ ...filter, status: 'active' }),
      this.teamModel.countDocuments({ ...filter, status: 'inactive' }),
      this.teamModel.aggregate<{ _id: null; count: number }>([
        { $match: filter },
        { $project: { size: { $size: '$memberIds' } } },
        { $group: { _id: null, count: { $sum: '$size' } } },
      ]),
    ]);
    return { total, active, inactive, memberCount: members[0]?.count ?? 0 };
  }

  async create(dto: CreateTeamDto, actor: AuthenticatedUser) {
    await this.projects.assertProjectAccess(actor, dto.projectId);
    await this.assertEmployeesExist([dto.leadId, ...(dto.memberIds ?? [])]);

    const team = await this.teamModel.create({
      name: dto.name.trim(),
      leadId: new Types.ObjectId(dto.leadId),
      projectId: new Types.ObjectId(dto.projectId),
      memberIds: this.uniqueIds(dto.memberIds),
      specialty: dto.specialty ?? '',
      status: dto.status ?? 'active',
      createdBy: new Types.ObjectId(actor.id),
    });

    await this.syncEmployees(team, []);
    await this.projects.syncTeamLinks(dto.projectId, team.id);
    return serialize(team.toObject());
  }

  async update(id: string, dto: UpdateTeamDto, actor: AuthenticatedUser) {
    const current = await this.teamModel.findOne({ _id: id, deletedAt: null });
    if (!current) throw BusinessException.notFound('Équipe');
    await this.projects.assertProjectAccess(actor, current.projectId.toString());

    if (dto.projectId && dto.projectId !== current.projectId.toString()) {
      await this.projects.assertProjectAccess(actor, dto.projectId);
    }
    if (dto.leadId || dto.memberIds) {
      await this.assertEmployeesExist([
        ...(dto.leadId ? [dto.leadId] : []),
        ...(dto.memberIds ?? []),
      ]);
    }

    const update: Record<string, unknown> = { ...dto, updatedBy: new Types.ObjectId(actor.id) };
    if (dto.leadId) update.leadId = new Types.ObjectId(dto.leadId);
    if (dto.projectId) update.projectId = new Types.ObjectId(dto.projectId);
    if (dto.memberIds) update.memberIds = this.uniqueIds(dto.memberIds);
    if (dto.name) update.name = dto.name.trim();

    const previousMembers = [current.leadId, ...(current.memberIds ?? [])].map((value) =>
      value.toString(),
    );
    const previousProjectId = current.projectId.toString();
    const team = await this.teamModel.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: 'after', runValidators: true },
    );
    if (!team) throw BusinessException.notFound('Équipe');

    await this.syncEmployees(team, previousMembers);
    const projectId = team.projectId.toString();
    if (projectId !== previousProjectId) {
      await this.projects.removeTeamLinks(previousProjectId, id);
    }
    await this.projects.syncTeamLinks(projectId, id);
    return serialize(team.toObject());
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const team = await this.teamModel.findOne({ _id: id, deletedAt: null });
    if (!team) throw BusinessException.notFound('Équipe');
    await this.projects.assertProjectAccess(actor, team.projectId.toString());

    await this.teamModel.updateOne(
      { _id: id },
      { $set: { deletedAt: new Date(), status: 'inactive', updatedBy: new Types.ObjectId(actor.id) } },
    );
    await this.employeeModel.updateMany(
      { teamId: team._id },
      { $unset: { teamId: 1 }, $pull: { projectIds: team.projectId } },
    );
    await this.projects.removeTeamLinks(team.projectId.toString(), id);
    return { id, deleted: true };
  }

  /** Adds the project to every member and removes it from members that left. */
  private async syncEmployees(team: Team & { _id: Types.ObjectId }, previousMemberIds: string[]) {
    const currentIds = [team.leadId, ...(team.memberIds ?? [])];
    const currentSet = new Set(currentIds.map((value) => value.toString()));

    await this.employeeModel.updateMany(
      { _id: { $in: currentIds } },
      { $set: { teamId: team._id }, $addToSet: { projectIds: team.projectId } },
    );

    const left = previousMemberIds.filter((value) => !currentSet.has(value));
    if (left.length === 0) return;

    const stillInProject = await this.teamModel
      .find({
        _id: { $ne: team._id },
        deletedAt: null,
        projectId: team.projectId,
        $or: [{ leadId: { $in: left.map((value) => new Types.ObjectId(value)) } }, { memberIds: { $in: left.map((value) => new Types.ObjectId(value)) } }],
      })
      .select('leadId memberIds')
      .lean();
    const stillAssigned = new Set<string>();
    for (const row of stillInProject) {
      stillAssigned.add(row.leadId.toString());
      for (const memberId of row.memberIds ?? []) stillAssigned.add(memberId.toString());
    }

    const removable = left.filter((value) => !stillAssigned.has(value));
    if (removable.length === 0) return;
    await this.employeeModel.updateMany(
      { _id: { $in: removable.map((value) => new Types.ObjectId(value)) }, teamId: team._id },
      { $unset: { teamId: 1 }, $pull: { projectIds: team.projectId } },
    );
  }

  private uniqueIds(values?: string[]): Types.ObjectId[] {
    const unique = new Map(objectIdArray(values).map((value) => [value.toString(), value]));
    return [...unique.values()];
  }

  private async assertEmployeesExist(ids: string[]): Promise<void> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return;
    const count = await this.employeeModel.countDocuments({
      _id: { $in: unique.map((value) => new Types.ObjectId(value)) },
      deletedAt: null,
    });
    if (count !== unique.length) {
      throw BusinessException.business('Un ou plusieurs employés sélectionnés sont introuvables.');
    }
  }
}
