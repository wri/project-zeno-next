# src/pages

FSD **pages** layer: one slice per route. The route component lives in the
slice's `ui/` segment with a default export, re-exported through `index.ts`;
`src/app/routes.tsx` lazy-loads it from there.

| Slice               | Owns                                             |
| ------------------- | ------------------------------------------------ |
| `alert-subscribers` | The superuser Active Subscriptions route (table) |

Only this page lives here today. The other route files move in PZB-1712.
