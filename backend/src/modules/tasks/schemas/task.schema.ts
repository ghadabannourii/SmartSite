import { Schema, type HydratedDocument, type Types } from 'mongoose';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskPriority,
} from '../../../common/constants/enums.js';

export const TASK_MODEL = 'Task';

export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriorityValue = (typeof TASK_PRIORITIES)[number];

export interface TaskComment {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  content: string;
  createdAt: Date;
}

export interface Task {
  title: string;
  description: string;
  projectId: Types.ObjectId;
  parentTaskId?: Types.ObjectId;
  status: TaskStatus;
  priority: TaskPriorityValue;
  assigneeIds: Types.ObjectId[];
  teamId?: Types.ObjectId;
  startDate: Date;
  dueDate: Date;
  completedAt?: Date;
  progress: number;
  dependencies: Types.ObjectId[];
  tags: string[];
  comments: TaskComment[];
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type TaskDocument = HydratedDocument<Task>;

const CommentSchema = new Schema<TaskComment>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    content: { type: String, required: true, trim: true, maxlength: 2000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

export const TaskSchema = new Schema<Task>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 4000, default: '' },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    parentTaskId: { type: Schema.Types.ObjectId, ref: 'Task', index: true },
    status: { type: String, enum: TASK_STATUSES, default: 'TODO', index: true },
    priority: { type: String, enum: TASK_PRIORITIES, default: 'MEDIUM', index: true },
    assigneeIds: [{ type: Schema.Types.ObjectId, ref: 'Employee' }],
    teamId: { type: Schema.Types.ObjectId, ref: 'Team' },
    startDate: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    completedAt: { type: Date },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    dependencies: [{ type: Schema.Types.ObjectId, ref: 'Task' }],
    tags: [{ type: String, maxlength: 60 }],
    comments: { type: [CommentSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'tasks', versionKey: false },
);

TaskSchema.index({ projectId: 1, status: 1, deletedAt: 1 });
TaskSchema.index({ assigneeIds: 1, status: 1 });
TaskSchema.index({ dueDate: 1 });
TaskSchema.index({ title: 'text', description: 'text', tags: 'text' });
