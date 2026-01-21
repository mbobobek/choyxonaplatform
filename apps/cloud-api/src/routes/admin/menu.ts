import { FastifyInstance } from 'fastify';

type Handler = (request: any, reply: any) => any | Promise<any>;

export type AdminMenuHandlers = {
  listMenuCategoriesHandler: Handler;
  createMenuCategoryHandler: Handler;
  updateMenuCategoryHandler: Handler;
  deleteMenuCategoryHandler: Handler;

  listMenuItemsHandler: Handler;
  createMenuItemHandler: Handler;
  updateMenuItemHandler: Handler;
  deleteMenuItemHandler: Handler;

  uploadMenuImageHandler: Handler;
};

export function registerAdminMenuRoutes(app: FastifyInstance, h: AdminMenuHandlers) {
  app.get(
    '/admin/menu/categories',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.listMenuCategoriesHandler
  );
  app.post(
    '/admin/menu/categories',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.createMenuCategoryHandler
  );
  app.patch(
    '/admin/menu/categories/:id',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.updateMenuCategoryHandler
  );
  app.delete(
    '/admin/menu/categories/:id',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.deleteMenuCategoryHandler
  );

  app.get(
    '/admin/menu/items',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.listMenuItemsHandler
  );
  app.post(
    '/admin/menu/items',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.createMenuItemHandler
  );
  app.patch(
    '/admin/menu/items/:id',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.updateMenuItemHandler
  );
  app.delete(
    '/admin/menu/items/:id',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    h.deleteMenuItemHandler
  );

  app.post(
    '/admin/uploads',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    h.uploadMenuImageHandler
  );
}
