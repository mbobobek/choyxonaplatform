import { FastifyInstance } from 'fastify';

type Handler = (request: any, reply: any) => any | Promise<any>;

export type AdminEmployeeHandlers = {
  listEmployeeCategoriesHandler: Handler;
  createEmployeeCategoryHandler: Handler;
  getEmployeeStatsHandler: Handler;
  listEmployeesHandler: Handler;
  createEmployeeHandler: Handler;
  updateEmployeeHandler: Handler;
  deleteEmployeeHandler: Handler;
};

export function registerAdminEmployeeRoutes(
  app: FastifyInstance,
  h: AdminEmployeeHandlers
) {
  app.get(
    '/admin/employee-categories',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.listEmployeeCategoriesHandler
  );

  app.post(
    '/admin/employee-categories',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.createEmployeeCategoryHandler
  );

  app.get(
    '/admin/employees/stats',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.getEmployeeStatsHandler
  );

  app.get(
    '/admin/employees',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.listEmployeesHandler
  );

  app.post(
    '/admin/employees',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.createEmployeeHandler
  );

  app.patch(
    '/admin/employees/:id',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.updateEmployeeHandler
  );

  app.delete(
    '/admin/employees/:id',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.deleteEmployeeHandler
  );
}
