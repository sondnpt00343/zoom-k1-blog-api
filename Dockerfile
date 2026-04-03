FROM node:alpine3.23

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY prisma /app/
RUN npx prisma generate

EXPOSE 4000

CMD [ "npm", "run", "dev" ]
