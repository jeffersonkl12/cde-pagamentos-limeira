import 'vue-router'

/** What a route needs from the signed-in person. */
export type RouteAccess =
  | 'proposals'
  | 'payments'
  | 'people'
  | 'clients'
  | 'team-people'
  | 'client-side'
  | 'team-side'

declare module 'vue-router' {
  interface RouteMeta {
    /** Shown in the top bar. */
    title?: string
    /** Reachable without signing in. */
    public?: boolean
    access?: RouteAccess[]
  }
}
