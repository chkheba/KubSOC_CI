# Image Node.js LTS
FROM node:22-bookworm-slim

# Répertoire de travail
WORKDIR /app

# Installation des dépendances
COPY package*.json ./
RUN npm ci --omit=dev

# Copie du code source
COPY . .

# Utilisateur non privilégié
USER node

# Port de l'application
EXPOSE 3000

# Démarrage
CMD ["npm", "start"]