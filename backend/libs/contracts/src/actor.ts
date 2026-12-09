import type { Role } from './roles.js';

export interface Actor {
  userId: string;
  employeeId: string;
  role: Role;
}

export interface Msg<T> {
  actor: Actor;
  data: T;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PageQuery {
  page?: number;
  pageSize?: number;
  search?: string;
}
