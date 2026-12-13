# syntax=docker/dockerfile:1
ARG BASE=ghcr.io/akuchin/ai-factory/agent-base:1
ARG UV_VERSION=0.13.6
FROM ghcr.io/astral-sh/uv:${UV_VERSION} AS uv

FROM ${BASE}
ARG PYTHON_VERSION=3.12
USER root

COPY --from=uv /uv /uvx /usr/local/bin/
ENV UV_PYTHON_INSTALL_DIR=/opt/uv-python \
    UV_PYTHON_BIN_DIR=/usr/local/bin \
    UV_CACHE_DIR=/cache/uv \
    UV_LINK_MODE=copy
RUN uv python install "${PYTHON_VERSION}" \
 && chown -R agent:agent /opt/uv-python \
 && mkdir -p /cache/uv \
 && chown -R agent:agent /cache

USER agent
ENV PATH=/home/agent/.local/bin:$PATH
