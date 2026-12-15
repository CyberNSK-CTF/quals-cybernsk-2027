export const paths = {
  home: '/',
  login: '/login',
  register: '/register',
  cabinet: {
    root: '/app',
    audits: '/app/audits',
    findings: '/app/findings',
    tools: '/app/tools',
    settings: '/app/settings',
  },
  admin: {
    root: '/admin',
    users: '/admin/users',
    audits: '/admin/audits',
  },
} as const;
