FROM node:20-alpine

WORKDIR /app

# Copy package files first (Docker layer caching - only re-install if these change)
COPY package*.json ./

RUN npm ci

# Copy source code
COPY . .

# Build TypeScript to JavaScript
RUN npm run build

EXPOSE 3000

# Run the compiled JavaScript
CMD ["node", "dist/src/main"]
