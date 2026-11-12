import { Schema, type HydratedDocument, type Types } from 'mongoose';
import { EMPLOYEE_STATUSES, type EmployeeStatus } from '../../../common/constants/enums.js';

export const EMPLOYEE_MODEL = 'Employee';

export interface Employee {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  position: string;
  department: string;
  skills: string[];
  certifications: string[];
  status: EmployeeStatus;
  availability: boolean;
  projectIds: Types.ObjectId[];
  teamId?: Types.ObjectId;
  hireDate: Date;
  salary?: number;
  avatar?: string;
  address?: string;
  emergencyContact?: string;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type EmployeeDocument = HydratedDocument<Employee>;

export const EmployeeSchema = new Schema<Employee>(
  {
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    lastName: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 160 },
    phone: { type: String, trim: true, maxlength: 30, default: '' },
    position: { type: String, required: true, trim: true, maxlength: 120 },
    department: { type: String, trim: true, maxlength: 120, default: '' },
    skills: [{ type: String, maxlength: 80 }],
    certifications: [{ type: String, maxlength: 160 }],
    status: { type: String, enum: EMPLOYEE_STATUSES, default: 'available', index: true },
    availability: { type: Boolean, default: true },
    projectIds: [{ type: Schema.Types.ObjectId, ref: 'Project' }],
    teamId: { type: Schema.Types.ObjectId, ref: 'Team' },
    hireDate: { type: Date, required: true },
    salary: { type: Number, min: 0 },
    avatar: { type: String, maxlength: 500 },
    address: { type: String, maxlength: 300 },
    emergencyContact: { type: String, maxlength: 160 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'employees', versionKey: false },
);

EmployeeSchema.index({ email: 1 });
EmployeeSchema.index({ teamId: 1 });
EmployeeSchema.index({ projectIds: 1 });
EmployeeSchema.index({ deletedAt: 1 });
