# Сборка
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Пусто = запросы идут на тот же домен (/api), их проксирует nginx
ARG VITE_API_URL=
ENV VITE_API_URL=$VITE_API_URL
# Путь админки (по умолчанию admin). Нестандартный путь не защита, а способ не светить вход
ARG VITE_ADMIN_PATH=admin
ENV VITE_ADMIN_PATH=$VITE_ADMIN_PATH
RUN npm run build

# Раздача статики + прокси /api на бэкенд
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
