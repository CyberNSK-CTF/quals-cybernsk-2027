import { http, toPage, type Page, type PageParams, type PaginatedDTO } from '@/shared/api';
import { env } from '@/shared/config';
import type { Audit, AuditStatus } from '../model/types';
import type { AuditDTO } from './dto';
import { mapAudit } from './mapper';
import { mockListAllAudits, mockListAudits } from './mock';

export interface AuditsQuery extends PageParams {
  status?: AuditStatus;
  search?: string;
}

export interface AuditRepository {
  list(q: AuditsQuery, signal?: AbortSignal): Promise<Page<Audit>>;
  listAll(q: AuditsQuery, signal?: AbortSignal): Promise<Page<Audit>>;
}

const toQuery = (q: AuditsQuery) => ({ page: q.page, page_size: q.pageSize, status: q.status, search: q.search });

const httpList = async (path: string, q: AuditsQuery, signal?: AbortSignal) =>
  toPage(await http.get<PaginatedDTO<AuditDTO>>(path, { signal, query: toQuery(q) }), q, mapAudit);

export const auditRepository: AuditRepository = {
  list: (q, signal) =>
    env.isMocked('audits') ? mockListAudits(q).then((d) => toPage(d, q, mapAudit)) : httpList('/api/v1/audits', q, signal),
  listAll: (q, signal) =>
    env.isMocked('adminAudits')
      ? mockListAllAudits(q).then((d) => toPage(d, q, mapAudit))
      : httpList('/api/v1/admin/audits', q, signal),
};
