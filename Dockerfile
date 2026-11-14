FROM node:lts-alpine
WORKDIR /usr/src/app
COPY . .
RUN npm install --omit=dev
EXPOSE 21 21000-21010
CMD ["npm", "start"]
