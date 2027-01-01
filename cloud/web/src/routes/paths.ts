export const paths = {
  login: '/login',
  dashboard: '/',
  reports: {
    accounts: '/reports/accounts',
    daily: '/reports/daily',
  },
  sessions: {
    root: '/sessions',
    detail: (key: number, tool: string, session: string) =>
      `/sessions/detail?${new URLSearchParams({ key: String(key), tool, session })}`,
  },
  accounts: '/accounts',
  people: '/people',
  audit: '/audit',
};
