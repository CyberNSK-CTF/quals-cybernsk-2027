import { http, toPage, type Page, type PageParams, type PaginatedDTO } from '@/shared/api';
import { env } from '@/shared/config';
import type { Finding, FindingStatus, Severity } from '../model/types';
import type { FindingDTO } from './dto';
import { mapFinding } from './mapper';
import { mockListFindings } from './mock';

export interface FindingsQuery extends PageParams {
  severity?: Severity;
  status?: FindingStatus;
  search?: string;
}

export interface FindingRepository {
  list(q: FindingsQuery, signal?: AbortSignal): Promise<Page<Finding>>;
}

const httpRepo: FindingRepository = {
  async list(q, signal) {
    const dto = await http.get<PaginatedDTO<FindingDTO>>('/api/v1/findings', {
      signal,
      query: { page: q.page, page_size: q.pageSize, severity: q.severity, status: q.status, search: q.search },
    });
    return toPage(dto, q, mapFinding);
  },
};

const mockRepo: FindingRepository = {
  async list(q) {
    return toPage(await mockListFindings(q), q, mapFinding);
  },
};

export const findingRepository = env.isMocked('findings') ? mockRepo : httpRepo;
