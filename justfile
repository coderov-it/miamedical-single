# Setup and first-time steps: docs/code/deploy.md

# Build and ship one environment with shipdeck: `just deploy dev` or `just deploy prod`
deploy env: (_ship if env == "prod" { "production" } else if env == "dev" { "dev" } else { error("usage: just deploy dev|prod") })

[private]
_ship target:
    shipdeck deploy {{ target }} -E deploy/.env.{{ target }}
