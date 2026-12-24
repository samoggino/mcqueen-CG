FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf

# Il sito e' statico: non c'e' nulla da compilare. I file esclusi sono in .dockerignore.
# --chmod serve perche' nginx deve poter leggere anche i file che sul PC sono privati (600).
COPY --chmod=755 . /usr/share/nginx/html
