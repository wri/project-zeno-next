# src/entities

FSD **entities** layer: the business nouns the app shares across features.
Each slice exposes a public API through its `index.ts`; import only from there.

| Slice         | Owns                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------- |
| `aoi`         | Area of interest types (`AOI`, `AOISelection`) and reference-area search                  |
| `chat`        | Stream, message, `ui_context` and nudge types (types only for now)                        |
| `blog`        | Cited blog articles, citation parsing and their cards                                     |
| `custom-area` | User-saved areas                                                                          |
| `dataset`     | Dataset types, the catalogue and its text, search and filters, legend code, dataset cards |
| `insight`     | `InsightWidget`, chart colour fields, analysis inputs and insight helpers                 |
| `profile`     | Profile fields, their wire schemas, account-form validation and the requirement marker    |
| `map`         | Boundary layers (`selectLayerOptions`, concession styles) and the imagery payload type    |
| `session`     | Auth state, signup metadata, agent profile, user-type flags and the prompt quota          |
| `user`        | Account rules features share: internal or external audience (`audienceOf`)                |
| `user-aoi`    | Areas a user has picked or saved                                                          |
