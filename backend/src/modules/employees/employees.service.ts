import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { BusinessException } from '../../common/exceptions/business.exception.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { objectIdArray } from '../../common/utils/mongo.util.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import { serialize } from '../../common/utils/serialize.util.js';
import type {
  CreateEmployeeDto,
  ListEmployeesQueryDto,
  UpdateEmployeeDto,
} from './dto/employees.dto.js';
import { EMPLOYEE_MODEL, type Employee } from './schemas/employee.schema.js';

@Injectable()
export class EmployeesService {
  constructor(@InjectModel(EMPLOYEE_MODEL) private readonly employeeModel: Model<Employee>) {}

  async list(query: ListEmployeesQueryDto) {
    const filter: QueryFilter<Employee> = { deletedAt: null };
    if (query.status) filter.status = query.status;
    if (query.department) filter.department = query.department;
    if (query.teamId) filter.teamId = new Types.ObjectId(query.teamId);
    if (query.projectId) filter.projectIds = new Types.ObjectId(query.projectId);
    if (query.availability !== undefined) filter.availability = query.availability;
    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [
        { firstName: regex },
        { lastName: regex },
        { email: regex },
        { position: regex },
        { skills: regex },
      ];
    }
    const page = await paginate(this.employeeModel, filter, query, {
      sort: { lastName: 1, firstName: 1 },
      allowedSortFields: ['lastName', 'firstName', 'hireDate', 'status', 'createdAt'],
      transform: (doc) => serialize(doc),
    });
    return { data: page.data, meta: page.meta };
  }

  async findAll() {
    const docs = await this.employeeModel.find({ deletedAt: null }).sort({ lastName: 1 }).lean();
    return docs.map((doc) => serialize(doc));
  }

  async findOne(id: string) {
    const employee = await this.employeeModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!employee) throw BusinessException.notFound('Employé');
    return serialize(employee);
  }

  async stats() {
    const [total, available, assigned, onLeave, inactive] = await Promise.all([
      this.employeeModel.countDocuments({ deletedAt: null }),
      this.employeeModel.countDocuments({ deletedAt: null, status: 'available' }),
      this.employeeModel.countDocuments({ deletedAt: null, status: 'assigned' }),
      this.employeeModel.countDocuments({ deletedAt: null, status: 'on-leave' }),
      this.employeeModel.countDocuments({ deletedAt: null, status: 'inactive' }),
    ]);
    return { total, available, assigned, onLeave, inactive };
  }

  async create(dto: CreateEmployeeDto, actor: AuthenticatedUser) {
    await this.assertEmailAvailable(dto.email);
    const employee = await this.employeeModel.create({
      ...dto,
      email: dto.email.toLowerCase(),
      projectIds: objectIdArray(dto.projectIds),
      teamId: dto.teamId ? new Types.ObjectId(dto.teamId) : undefined,
      hireDate: new Date(dto.hireDate),
      createdBy: new Types.ObjectId(actor.id),
    });
    return serialize(employee.toObject());
  }

  async update(id: string, dto: UpdateEmployeeDto, actor: AuthenticatedUser) {
    const current = await this.employeeModel.findOne({ _id: id, deletedAt: null });
    if (!current) throw BusinessException.notFound('Employé');

    if (dto.email && dto.email.toLowerCase() !== current.email) {
      await this.assertEmailAvailable(dto.email, id);
    }

    const update: Record<string, unknown> = { ...dto, updatedBy: new Types.ObjectId(actor.id) };
    if (dto.email) update.email = dto.email.toLowerCase();
    if (dto.projectIds) update.projectIds = objectIdArray(dto.projectIds);
    if (dto.teamId !== undefined) {
      update.teamId = dto.teamId ? new Types.ObjectId(dto.teamId) : null;
    }
    if (dto.hireDate) update.hireDate = new Date(dto.hireDate);

    const employee = await this.employeeModel.findByIdAndUpdate(
      id,
      { $set: update },
      { returnDocument: 'after', runValidators: true },
    );
    if (!employee) throw BusinessException.notFound('Employé');
    return serialize(employee.toObject());
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const result = await this.employeeModel.updateOne(
      { _id: id, deletedAt: null },
      { $set: { deletedAt: new Date(), status: 'inactive', updatedBy: new Types.ObjectId(actor.id) } },
    );
    if (result.matchedCount === 0) throw BusinessException.notFound('Employé');
    return { id, deleted: true };
  }

  private async assertEmailAvailable(email: string, excludeId?: string): Promise<void> {
    const filter: QueryFilter<Employee> = {
      email: email.toLowerCase(),
      deletedAt: null,
    };
    if (excludeId) filter._id = { $ne: new Types.ObjectId(excludeId) };
    const existing = await this.employeeModel.findOne(filter);
    if (existing) throw BusinessException.conflict('Un employé avec cet email existe déjà.');
  }
}
