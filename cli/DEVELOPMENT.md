# VdevAI CLI development

```bash
npm run cli:build    # build the CLI bundle
npm run cli:test     # run CLI tests
npm run cli:watch    # rebuild on change
npm run cli:run      # run the built CLI
```

The CLI imports shared code from `../src`. Run `npm run protos` at the repository
root after changing any `.proto` file. Do not add upstream Cline branding to new
user-facing output; attribution belongs in the root `NOTICE`.
