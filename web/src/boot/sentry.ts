import * as Sentry from '@sentry/vue';
import { boot } from 'quasar/wrappers';
import { version } from '../../package.json';

export default boot(({ app, router }) => {
  const dsn = process.env.QUASAR_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    app,
    dsn,
    integrations: [Sentry.browserTracingIntegration({ router }), Sentry.replayIntegration()],
    environment: process.env.QUASAR_ENVIRONMENT,
    release: version,
    tracesSampleRate: process.env.QUASAR_ENVIRONMENT === 'production' ? 0.1 : 1.0,

    tracePropagationTargets: [
      'localhost',
      process.env.INTERACTION_INFRA_API as string,
      process.env.BACKEND_API as string,
      window.location.origin,
    ].filter((v) => !!v),

    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,
  });
});
export const setSentryUserInfo = (user: { id: string; name: string }) => {
  const dsn = process.env.QUASAR_SENTRY_DSN;
  if (!dsn) return;
  Sentry.setUser({ id: user.id, name: user.name });
};
