import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { csrf } from 'hono/csrf';
import { requestId } from 'hono/request-id';
import { secureHeaders } from 'hono/secure-headers';

import { env } from './config/env.ts';
import { db } from './infra/db/client.ts';
import { beaconResourcePolicy, productViewRoutes } from './modules/product-views/routes.ts';
import { analyticsAdminRoutes } from './modules/analytics/routes.ts';
import { accountDeletionRoutes } from './modules/account-deletion/routes.ts';
import { adminUserRoutes } from './modules/admin-users/routes.ts';
import { authRoutes } from './modules/auth/routes.ts';
import { customerAccountRoutes } from './modules/customer-account/routes.ts';
import { customerAuthRoutes } from './modules/customer-auth/routes.ts';
import { emailPreviewRoutes } from './modules/email-preview/routes.ts';
import {
  orderDisputeAdminRoutes,
  orderDisputePublicRoutes,
} from './modules/order-disputes/routes.ts';
import { blogAdminRoutes, blogPublicRoutes } from './modules/blog/routes.ts';
import { contractCustomerRoutes } from './modules/contracts/customer-routes.ts';
import { contractAdminRoutes, contractPublicRoutes } from './modules/contracts/routes.ts';
import { backupAdminRoutes } from './modules/backup/routes.ts';
import { settingsPublicRoutes } from './modules/settings/public-routes.ts';
import { settingsAdminRoutes } from './modules/settings/routes.ts';
import { superOperationAdminRoutes } from './modules/super-operations/routes.ts';
import { categoryAdminRoutes, categoryPublicRoutes } from './modules/categories/routes.ts';
import { healthRoutes } from './modules/health/routes.ts';
import { mediaRoutes } from './modules/media/routes.ts';
import { notificationAdminRoutes } from './modules/notifications/admin-routes.ts';
import { notificationCustomerRoutes } from './modules/notifications/customer-routes.ts';
import { notificationPreferenceRoutes, pushDeviceRoutes } from './modules/push/routes.ts';
import { stockHistoryAdminRoutes } from './modules/stock-history/routes.ts';
import { orderRefundAdminRoutes } from './modules/order-refunds/routes.ts';
import {
  attentionAdminRoutes,
  returnInspectionOrderRoutes,
  returnsAdminRoutes,
} from './modules/return-inspections/routes.ts';
import { cartAdminRoutes, orderAdminRoutes, orderPublicRoutes } from './modules/orders/routes.ts';
import {
  paymentCustomerRoutes,
  paymentPublicRoutes,
  paymentWebhookRoutes,
} from './modules/payments/online-routes.ts';
import { orderLinkPublicRoutes } from './modules/order-links/routes.ts';
import { paymentAdminRoutes } from './modules/payments/routes.ts';
import { productAdminRoutes, productPublicRoutes } from './modules/products/routes.ts';
import {
  rentalExtensionAdminRoutes,
  rentalExtensionCustomerRoutes,
} from './modules/rental-extensions/routes.ts';
import {
  terminationAdminRoutes,
  terminationPublicRoutes,
} from './modules/rental-terminations/routes.ts';
import { rentalAdminRoutes } from './modules/rentals/routes.ts';
import { legalAdminRoutes, legalPublicRoutes } from './modules/legal/routes.ts';
import { termsAdminRoutes, termsPublicRoutes } from './modules/terms/routes.ts';
import { translationAdminRoutes } from './modules/translation/routes.ts';
import { withCustomerSession } from './shared/auth/customer-session.ts';
import { withSession } from './shared/auth/session.ts';
import type { AppEnv } from './shared/http/context.ts';
import { onError, onNotFound } from './shared/http/error-handler.ts';
import { requestLogger } from './shared/http/request-log.ts';

const app = new Hono<AppEnv>();

app.use('*', requestId());
/* Before secureHeaders so it has the last word on this one route; see product-views/routes.ts. */
app.post('/api/products/:id/view', beaconResourcePolicy);
app.use('*', secureHeaders());
app.use('*', requestLogger);
app.use('*', async (c, next) => {
  c.set('db', db);
  await next();
});

app.use(
  '/api/*',
  cors({
    origin: env.CORS_ORIGINS,
    credentials: true,
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  }),
);
app.use('/api/*', csrf({ origin: env.CORS_ORIGINS }));
app.use('/api/*', withSession);
/* Storefront sessions resolve alongside back-office ones. Both middlewares
   short-circuit when their cookie is absent, so an anonymous request still costs
   no query — and a browser holding both cookies is a normal state, not a clash. */
app.use('/api/*', withCustomerSession);

/*
  Mounted on its own, ahead of the chain and outside `/api`, for three reasons: it
  serves HTML to a human rather than JSON to the RPC client, so it has nothing to
  contribute to `AppType`; it needs neither CORS, CSRF nor a session; and it must not
  exist in production, which a conditional cannot express inside a chained expression.
*/
if (env.NODE_ENV !== 'production') {
  app.route('/email-preview', emailPreviewRoutes);
  console.log('[email-preview] template gallery at /email-preview');
}

/**
 * Module mounting. Chained `.route()` calls preserve the literal route types,
 * which is what makes the `hc<AppType>` RPC client on the frontends fully typed.
 */
const routes = app
  .route('/health', healthRoutes)
  .route('/api/auth', authRoutes)
  .route('/api/products', productViewRoutes)
  .route('/api/products', productPublicRoutes)
  .route('/api/categories', categoryPublicRoutes)
  .route('/api/terms', termsPublicRoutes)
  .route('/api/settings', settingsPublicRoutes)
  .route('/api/legal', legalPublicRoutes)
  .route('/api/orders', orderPublicRoutes)
  .route('/api/payments', paymentPublicRoutes)
  .route('/api/order-links', orderLinkPublicRoutes)
  .route('/api/webhooks/payments', paymentWebhookRoutes)
  .route('/api/order-disputes', orderDisputePublicRoutes)
  .route('/api/customer/auth', customerAuthRoutes)
  /* Before the bare `/api/customer` mount, matching how `auth` sits above it:
     the more specific prefix is declared first so the path it owns is obvious
     here rather than a property of router fall-through. */
  .route('/api/customer/notifications', notificationCustomerRoutes)
  .route('/api/customer/notification-preferences', notificationPreferenceRoutes)
  .route('/api/customer/push', pushDeviceRoutes)
  .route('/api/customer/account-deletion', accountDeletionRoutes)
  .route('/api/customer/rental-extensions', rentalExtensionCustomerRoutes)
  .route('/api/customer/contracts', contractCustomerRoutes)
  .route('/api/customer/payments', paymentCustomerRoutes)
  .route('/api/customer', customerAccountRoutes)
  .route('/api/media', mediaRoutes)
  .route('/api/admin/products', productAdminRoutes)
  .route('/api/admin/products', stockHistoryAdminRoutes)
  .route('/api/admin/categories', categoryAdminRoutes)
  .route('/api/admin/terms', termsAdminRoutes)
  .route('/api/admin/legal', legalAdminRoutes)
  .route('/api/admin/orders', orderAdminRoutes)
  .route('/api/admin/orders', orderRefundAdminRoutes)
  .route('/api/admin/orders', returnInspectionOrderRoutes)
  .route('/api/admin/attention', attentionAdminRoutes)
  .route('/api/admin/returns', returnsAdminRoutes)
  .route('/api/admin/analytics', analyticsAdminRoutes)
  .route('/api/admin/carts', cartAdminRoutes)
  .route('/api/admin/order-disputes', orderDisputeAdminRoutes)
  .route('/api/admin/settings', settingsAdminRoutes)
  .route('/api/admin/backups', backupAdminRoutes)
  .route('/api/admin/contracts', contractAdminRoutes)
  .route('/api/admin/blog', blogAdminRoutes)
  .route('/api/admin/users', adminUserRoutes)
  .route('/api/admin/super-operations', superOperationAdminRoutes)
  .route('/api/admin/rentals', rentalAdminRoutes)
  .route('/api/admin/rentals', terminationAdminRoutes)
  .route('/api/admin/rental-extensions', rentalExtensionAdminRoutes)
  .route('/api/admin/payments', paymentAdminRoutes)
  .route('/api/admin/translate', translationAdminRoutes)
  .route('/api/admin/notifications', notificationAdminRoutes)
  .route('/api/contracts', contractPublicRoutes)
  .route('/api/rental-terminations', terminationPublicRoutes)
  .route('/api/blog', blogPublicRoutes);

app.onError(onError);
app.notFound(onNotFound);

export type AppType = typeof routes;
export { app };
