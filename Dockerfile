# One container runs the API and serves the built frontend on the same address.
#   docker build -t wash-me-ney-ney .
#   docker run -p 4000:4000 -e MONGODB_URI=... -e CORS_ORIGIN=https://your-shop.example wash-me-ney-ney

FROM node:22-alpine AS build
WORKDIR /app
COPY backend/package*.json backend/
COPY frontend/package*.json frontend/
RUN npm ci --prefix backend && npm ci --prefix frontend
COPY backend backend
COPY frontend frontend
RUN npm --prefix backend run build && npm --prefix frontend run build

FROM node:22-alpine
ENV NODE_ENV=production PORT=4000
WORKDIR /app
COPY backend/package*.json backend/
RUN npm ci --prefix backend --omit=dev && npm cache clean --force
COPY --from=build /app/backend/dist backend/dist
COPY --from=build /app/frontend/dist frontend/dist
USER node
EXPOSE 4000
CMD ["node", "backend/dist/server.js"]
