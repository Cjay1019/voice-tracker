# Voice Tracker
https://voicetracker.connerleigh.com/

This is a simple web app that allows the user to create a list of characters, and record audio clips associated with these characters for reference. It was specifically designed to assist table top RPG game masters in remembering the unique voices they've created for their non-player characters.

The client is a React 19 single-page app (Vite, Material UI, TypeScript). It runs on AWS: CloudFront and S3 serve the site, an HTTP API with one Lambda per route handles requests, DynamoDB stores the data, and a second S3 bucket stores the audio. Everything is defined with CDK and deployed by GitHub Actions. Sign-in goes through a shared Cognito user pool that lives in the [`aws-platform`](https://github.com/Cjay1019/aws-platform) repo.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Architecture

```
voicetracker.connerleigh.com ──► CloudFront
   ├─ default  ──► S3 web bucket (private, origin access control)
   │               + a function that rewrites extensionless paths to /index.html
   └─ /api/*   ──► HTTP API (Cognito JWT authorizer) ──► 6 Lambdas (Node 24, arm64)
                                                          ├─► DynamoDB (single table)
                                                          └─► S3 audio bucket (private)

auth.connerleigh.com ──► Cognito managed login (shared pool, owned by aws-platform)
```

The API is served under the same domain as the site, so it needs no CORS settings. The user's name and theme come from the shared profile API (`GET` and `PATCH /me`) in `aws-platform`, which the client calls cross-origin.

**Auth.** The client signs in through the Cognito hosted page (authorization code with PKCE) and sends the ID token as a `Bearer` token. The API's JWT authorizer trusts only this stage's app client. Handlers take the user from the token's `sub`, never from the request body, and every DynamoDB key includes it, so one user can't reach another's data.

**Audio.** The API never handles audio bytes. Creating or re-recording a character returns a presigned S3 POST (MP3 only, 20 MB limit) and the browser uploads straight to the audio bucket. Listing characters returns a presigned GET URL for each recording.

**Data.** One table with on-demand billing and point-in-time recovery:

| Item      | PK           | SK          |
|-----------|--------------|-------------|
| Profile   | `USER#<sub>` | `PROFILE`   |
| Character | `USER#<sub>` | `CHAR#<id>` |

Audio objects are stored at `audio/<sub>/<id>.mp3`.

**API**

The client no longer calls `/api/me`; `getMe` and `updateMe` remain so the previous client still works after a rollback.

| Method | Path                    | Handler           |
|--------|-------------------------|-------------------|
| GET    | `/api/me`               | `getMe`           |
| PATCH  | `/api/me`               | `updateMe`        |
| GET    | `/api/characters`       | `listCharacters`  |
| POST   | `/api/characters`       | `createCharacter` |
| PATCH  | `/api/characters/{id}`  | `updateCharacter` |
| DELETE | `/api/characters/{id}`  | `deleteCharacter` |

## Repository layout

An npm workspace with three packages:

```
client/        React app (Vite). Builds to client/build
services/api/  Lambda handlers, the shared route table, and the local dev server
infra/         CDK app: Cert, Data, Api and Web stacks
```

`services/api/src/routes.ts` is the single list of routes. CDK builds the API routes, Lambdas and per-route IAM permissions from it, and the local dev server mounts the same list, so the two can't drift apart. `services/api/src/lib/wire.ts` holds the request and response types shared by the API and the client.

## Local development

You need Node 22.12 or newer (CI uses 26) and an AWS profile for the account, because local development runs against a real `dev` stage in AWS.

1. Deploy the shared auth stack from [`aws-platform`](https://github.com/Cjay1019/aws-platform) first. It creates the Cognito pool, the `voice-tracker-dev` app client and the profile API.
2. Copy `.env.example` to `.env` and fill it in. The file is gitignored.
3. Sign in to AWS (`aws sso login`) and install: `npm install`.
4. Deploy the dev data stack once: `npm run deploy:dev`. It creates a dev table and audio bucket, and nothing else.
5. Start everything: `npm run dev`.

`npm run dev` runs the API and the client together:

- **API** on port 3001: a Hono server that runs the real Lambda handlers. It finds the dev table, bucket and Cognito client from the stack outputs and SSM, and checks tokens the same way the deployed authorizer does.
- **Client** on port 3000: Vite proxies `/api` to the API. Before it starts, a script writes `client/.env.development.local` from SSM.

Sign in at http://localhost:3000. The dev app client only allows that callback URL.

## Checks

```
npm run lint
npm run typecheck
npm test
npm run synth                                    # prod needs client/build, so build the client first
npm run build -w voice-tracker-client && npm run smoke -w voice-tracker-client
```

The smoke test loads the built bundle in jsdom and fails if the app throws on startup or renders nothing. The unit tests can't catch that: a dependency that breaks under strict ES modules passes in Vitest and still shows a blank page in the browser.

## Deploying

Pushing to `master` runs `.github/workflows/deploy.yml`:

1. A **check** job installs, lints, type-checks, tests, builds the client and runs the smoke test.
2. A **deploy** job (the `production` GitHub environment) assumes the `gha-deploy-voice-tracker` role through GitHub's OIDC provider and runs `cdk deploy --all`. No AWS keys are stored in GitHub.

The role, and the OIDC trust in it, are defined in `aws-platform`. The workflow reads these repository variables: `AWS_ACCOUNT_ID`, `AWS_REGION`, `DOMAIN_NAME`, `HOSTED_ZONE_ID`, `HOSTED_ZONE_NAME`, `OIDC_AUTHORITY`, `OIDC_CLIENT_ID`, `AUTH_DOMAIN` and `PROFILE_API_URL`. The last four are public values from `aws-platform`, which the client is built with.

Stacks, in dependency order: `VoiceTracker-Prod-Cert` (us-east-1, for CloudFront's certificate), `-Data`, `-Api`, `-Web`. Dev deploys only `VoiceTracker-Dev-Data`, from your machine, and never from CI.

## Things to know

- **The table and both audio buckets are stateful.** In prod they have retain policies and the table has deletion protection. Renaming one in CDK creates a new empty resource and leaves the old one behind, so a rename needs a deliberate migration.
- **Resource names are set explicitly** (`infra/lib/names.ts`) so the console is readable: `voice-tracker-<stage>`, `voice-tracker-<stage>-audio`, `voice-tracker-prod-web`, and `voice-tracker-prod-<route>` for the Lambdas. S3 names are global, so a new one may need a different name if it's taken.
- **The API stack refers to the table and audio bucket by name**, not by reference to the Data stack, so changes to the data resources are never blocked by a cross-stack export that is still in use.
- **Cost** is close to zero at personal scale: on-demand DynamoDB, Lambda and API Gateway free tiers, and Cognito's free tier (10,000 monthly active users).
