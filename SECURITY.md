# Security

## Reporting a vulnerability

Please do not open a public issue. Report it privately through
[GitHub Security Advisories](https://github.com/Jcaro10/jobtrack/security/advisories/new).

## Known and accepted risks

`npm audit` currently reports the issues below. Each one was reviewed and
accepted because it is not exploitable in this project and the suggested fix
would be worse than the risk. Dependabot will propose the upstream fixes.

| Advisory                                                                 | Package (path)                                                | Severity | Why it is accepted                                                                                                                                                                                                                                                                                    | Revisit when                                     |
| ------------------------------------------------------------------------ | ------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) | `effect@3.20.0` (`prisma` → `@prisma/config`), dev dependency | High     | ReDoS in a schema regex. Only the Prisma CLI uses it, to read our own `prisma.config.ts`; the runtime client (`@prisma/client`) is not affected, so no external input reaches it. `@prisma/config` pins `effect` to exactly `3.20.0`, and `npm audit fix --force` would downgrade Prisma from 7 to 6. | Prisma ships a release with `effect` > `3.22.0`. |
| [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w) | `minimatch` (`@nestjs/cli`), dev dependency                   | Low      | Only used by the Nest CLI on our own source files during development and builds. The suggested fix downgrades `@nestjs/cli`.                                                                                                                                                                          | `@nestjs/cli` updates `minimatch`.               |

## Dependency install scripts

npm 11 blocks dependency install scripts unless they are approved. The root
`package.json` explicitly denies them (`allowScripts`) for `prisma` and
`@prisma/engines`: Prisma 7 generates the client and runs migrations without
them, so no third-party code needs to run during `npm install`.
