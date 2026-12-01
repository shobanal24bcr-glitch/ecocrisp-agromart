import { Server as IOServer } from 'socket.io';
import type { Server as HTTPServer } from 'http';

let io: IOServer | null = null;

export function initIO(httpServer: HTTPServer): IOServer {
  io = new IOServer(httpServer, {
    pingTimeout: 60000,
    pingInterval: 25000,
    cors: {
      origin: (origin, callback) => {
        if (!origin || process.env.NODE_ENV === 'development') {
          return callback(null, true);
        }
        const allowed = [process.env.CLIENT_URL, 'http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173'].filter(Boolean);
        if (allowed.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, true); // Permissive in dev to avoid disconnects
      },
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    // Order tracking room
    socket.on('order:join', (orderId: string) => {
      if (orderId) socket.join(`order:${orderId}`);
    });
    socket.on('order:leave', (orderId: string) => {
      if (orderId) socket.leave(`order:${orderId}`);
    });

    // Customer personal room (for live contact replies, notifications)
    socket.on('user:join', (userId: string) => {
      if (userId) socket.join(`user:${userId}`);
    });
    socket.on('user:leave', (userId: string) => {
      if (userId) socket.leave(`user:${userId}`);
    });

    // Admin dashboard clients join the 'admin:live' room for real-time updates
    socket.on('admin:join', () => {
      socket.join('admin:live');
    });
    socket.on('admin:leave', () => {
      socket.leave('admin:live');
    });
  });

  return io;
}

export function getIO(): IOServer {
  if (!io) throw new Error('Socket.io not initialized — call initIO(server) first.');
  return io;
}

export function emitOrderUpdate(orderId: string, order: unknown) {
  if (!io) return;
  io.to(`order:${orderId}`).emit('order:update', order);
  io.emit('order:update', order);
  emitAdminUpdate('orders', 'update', order);
}

export function emitContactMessageUpdate(message: any) {
  if (!io) return;
  const userId = message?.user?._id || message?.user;
  if (userId) {
    io.to(`user:${String(userId)}`).emit('contact:update', message);
  }
  io.to('admin:live').emit('contact:update', message);
  io.emit('contact:update', message);
}

export function emitUserNotification(userId: string, notification: any) {
  if (!io || !userId) return;
  io.to(`user:${String(userId)}`).emit('notification:new', notification);
}

export function emitProductBackInStock(product: { id: string; name: string; slug: string; stock: number }) {
  if (!io) return;
  io.emit('product:back_in_stock', product);
}

export type AdminEntity = 'news' | 'products' | 'categories' | 'inventory' | 'orders' | 'offers' | 'bulk_requests' | 'settings' | 'contact_messages' | 'delivery_agents' | 'all';
export type AdminAction = 'create' | 'update' | 'delete' | 'bulk';

// Broadcast real-time changes to the admin portal whenever an AI action or API mutation runs
export function emitAdminUpdate(entity: AdminEntity, action: AdminAction, data?: unknown) {
  if (!io) return;
  io.to('admin:live').emit('admin:update', { entity, action, data, timestamp: new Date().toISOString() });
  io.emit('admin:update', { entity, action, data, timestamp: new Date().toISOString() });
}

export function emitAdminNewCustomer(customer: { id: string; name: string; email?: string; phone?: string; createdAt?: Date }) {
  if (!io) return;
  io.to('admin:live').emit('admin:new_customer', customer);
  io.emit('admin:new_customer', customer);
}

export function emitAdminLowStock(product: { id: string; name: string; sku?: string; stock: number; category?: string }) {
  if (!io) return;
  io.to('admin:live').emit('admin:low_stock', product);
  io.emit('admin:low_stock', product);
}

export function emitProductUpdate(product: any) {
  if (!io || !product) return;
  io.emit('product:update', product);
  io.emit('product:stock_update', {
    id: String(product._id || product.id),
    stock: product.stock,
    product,
  });
  emitAdminUpdate('products', 'update', product);
  emitAdminUpdate('inventory', 'update', product);
}

export function emitProductStockUpdate(productId: string, stock: number, product?: any) {
  if (!io) return;
  io.emit('product:stock_update', { id: String(productId), stock, product });
  if (product) {
    io.emit('product:update', product);
    emitAdminUpdate('inventory', 'update', product);
  }
}

export function emitProductDelete(productId: string) {
  if (!io) return;
  io.emit('product:delete', { id: String(productId) });
  emitAdminUpdate('products', 'delete', { id: String(productId) });
  emitAdminUpdate('inventory', 'update', { id: String(productId) });
}

export function emitNewsArticleUpdate(action: 'create' | 'update' | 'delete', article: any) {
  if (!io) return;
  io.emit('news:update', {
    action,
    article,
    id: String(article?._id || article?.id || article),
    timestamp: new Date().toISOString(),
  });
  emitAdminUpdate('news', action, article);
}

export function emitCategoryUpdate(action: 'create' | 'update' | 'delete', category: any) {
  if (!io) return;
  io.emit('category:update', {
    action,
    category,
    id: String(category?._id || category?.id || category),
    timestamp: new Date().toISOString(),
  });
  emitAdminUpdate('categories', action, category);
}

export function emitOfferUpdate(action: 'create' | 'update' | 'delete', offer: any) {
  if (!io) return;
  io.emit('offer:update', {
    action,
    offer,
    id: String(offer?._id || offer?.id || offer),
    timestamp: new Date().toISOString(),
  });
  emitAdminUpdate('offers', action, offer);
}

export function emitCommunityUpdate(action: 'create' | 'update' | 'delete' | 'like' | 'comment', post: any) {
  if (!io) return;
  io.emit('community:update', {
    action,
    post,
    id: String(post?._id || post?.id || post),
    timestamp: new Date().toISOString(),
  });
  const adminAction: AdminAction = action === 'delete' ? 'delete' : action === 'create' ? 'create' : 'update';
  emitAdminUpdate('all', adminAction, post);
}

export function emitAdminNewOrder(order: { id: string; orderNumber: string; deliveryName: string; total: number; itemsCount: number }) {
  if (!io) return;
  io.to('admin:live').emit('admin:new_order', order);
  io.emit('admin:new_order', order);
  emitAdminUpdate('orders', 'create', order);
}

export function emitAdminNewBulk(bulk: { id: string; name: string; product: string; quantity: string; phone?: string; orderAmount?: number }) {
  if (!io) return;
  io.to('admin:live').emit('admin:new_bulk', bulk);
  io.emit('admin:new_bulk', bulk);
  emitAdminUpdate('bulk_requests', 'create', bulk);
}

export function emitAdminOrderUpdate(order: { id: string; orderNumber: string; status: string; customerName?: string }) {
  if (!io) return;
  io.to('admin:live').emit('admin:order_update', order);
  io.emit('admin:order_update', order);
  emitAdminUpdate('orders', 'update', order);
}



