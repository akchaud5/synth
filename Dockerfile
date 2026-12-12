FROM rust:1.100.0-bookworm AS build
WORKDIR /src
RUN apt-get update && apt-get install -y --no-install-recommends pkg-config libssl-dev clang cmake && rm -rf /var/lib/apt/lists/*
COPY . .
RUN sed -i 's/127\.0\.0\.1:{port}/0.0.0.0:{port}/' crates/synth-mcp/src/server.rs && cargo build --locked --release -p synth-cli
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates ngspice kicad kicad-symbols kicad-footprints && rm -rf /var/lib/apt/lists/* && useradd -m synth
WORKDIR /app
COPY --from=build /src/target/release/synth /usr/local/bin/synth
COPY --from=build /src/registry /app/registry
COPY --from=build /src/examples /app/examples
RUN chown -R synth:synth /app
USER synth
ENV PORT=3000
CMD ["sh", "-c", "exec synth mcp --sse --port $PORT --registry /app/registry/parts"]
