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
    /** An area of the board: it shows the greeting and the area navigation, in the wider page. */
    board?: boolean
  }
}
