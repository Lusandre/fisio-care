export const environment = {
  production: true,
  useSupabase: true,
  supabaseUrl: 'https://zdpkqadcvidebpkheduk.supabase.co',
  supabasePublishableKey: 'sb_publishable_h8Soj5EQ2_UGfwoqkziy_w_iNiRX2Yv',
  sentryDsn:
    'https://d5b2f10ab5ae6be5e9ca56bf6e2bbda1@o4512593518788608.ingest.us.sentry.io/4512593533009920',
  sentryEnvironment: 'production',
  sentryTracesSampleRate: 0.1,
  appRelease: 'fisiocare-web@1.0.0',
} as const;
