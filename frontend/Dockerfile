# VentrixCarros Admin panel: build with Vite, serve with nginx.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Vite bakes these into the build, so pass them as build arguments.
# They are public addresses, never secrets.
ARG VITE_API_ORIGIN=http://localhost:5001
ARG VITE_WEBSITE_URL=https://www.ventrixcareeros.com
ARG VITE_HIRE_APP_URL=https://ventrix-hire.vercel.app
ENV VITE_API_ORIGIN=$VITE_API_ORIGIN VITE_WEBSITE_URL=$VITE_WEBSITE_URL VITE_HIRE_APP_URL=$VITE_HIRE_APP_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
