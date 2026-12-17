export { AuthActions } from './lib/ngrx-store/actions';

export { fromAuth } from './lib/ngrx-store';

export { AuthEffects } from './lib/ngrx-store/effects';

export { provideFirestoreUtils } from './lib/provide-firestore-utils';
export { provideFirestoreState } from './lib/ngrx-store/provide-firestore-state';
export { provideFirestoreAnalytics } from './lib/analytics/provide-firestore-analytics';
export { AnalyticsService } from './lib/analytics/analytics.service';
export { CrashReportingService } from './lib/analytics/crash-reporting.service';
export {
  ANALYTICS_EVENT_SURFACE,
  ANALYTICS_SURFACE_USER_PROPERTY,
  AnalyticsEvent,
  type AnalyticsEventName,
  type AnalyticsEventParamMap,
  type AnalyticsSurface,
  type BiteExplanationRequestResult,
  type ShareImageAction,
  type ShareImageCelebrationParam,
  type ShareImageParams,
  type YearRecapSharedParams,
  type ShareTarget,
  type StoreLinkSurface,
  type StoreListing,
  type TableOperationParams,
  type TableOperationStatus,
} from './lib/analytics/analytics-events';

export { authGuard } from './lib/auth.guard';
export { roleGuard } from './lib/role.guard';
export { startGuard } from './lib/start.guard';
export {
  documentOwnerGuard,
  type DocumentOwnerGuardOptions,
} from './lib/document-owner.guard';
export { RequestedUrlService } from './lib/requested-url.service';
export { freshSessionGuard } from './lib/fresh-session.guard';

export {
  AuthService,
  type TableClaimContext,
  type TableVisitClaimOutcome,
} from './lib/auth.service';

export { AppCheckReadinessService } from './lib/app-check-readiness.service';
export { StartupNavigationService } from './lib/startup-navigation.service';
export { AppCheckGateComponent } from './lib/app-check-gate/app-check-gate.component';
export { AuthStorageGateComponent } from './lib/auth-storage-gate/auth-storage-gate.component';
export { AuthStorageHealthService } from './lib/auth-storage-health.service';
export { isFirebaseAppCheckEnforced } from './lib/initialize-firebase-app-check';
export {
  type DeploymentStage,
  resolveDeploymentStage,
} from './lib/deployment-stage/deployment-stage';
export { StageRibbonComponent } from './lib/deployment-stage/stage-ribbon.component';
