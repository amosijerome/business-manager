FROM alpine:3.20

RUN apk add --no-cache mariadb-client openssl
WORKDIR /opt/bmos-backup
COPY deploy/database-backup.sh ./database-backup.sh
COPY deploy/database-restore.sh ./database-restore.sh
RUN chmod 700 database-backup.sh database-restore.sh

ENTRYPOINT ["sh", "/opt/bmos-backup/database-backup.sh"]
