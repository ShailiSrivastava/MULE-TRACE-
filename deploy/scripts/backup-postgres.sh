#!/usr/bin/env bash
set -Eeuo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd -- "${script_dir}/../.." && pwd)"

: "${MULETRACE_BACKUP_DIR:?Set an absolute, protected backup directory}"
: "${MULETRACE_ENV_FILE:?Set the absolute path to .env.production}"
: "${MULETRACE_BACKUP_AGE_RECIPIENT:?Set the approved age public recipient}"

[[ "${MULETRACE_BACKUP_DIR}" = /* ]] || { echo "Backup directory must be absolute." >&2; exit 2; }
[[ -f "${MULETRACE_ENV_FILE}" ]] || { echo "Production environment file is unavailable." >&2; exit 2; }
command -v docker >/dev/null || { echo "Docker CLI is required." >&2; exit 2; }
command -v age >/dev/null || { echo "age is required to encrypt the backup." >&2; exit 2; }
command -v sha256sum >/dev/null || { echo "sha256sum is required." >&2; exit 2; }

umask 077
mkdir -p -- "${MULETRACE_BACKUP_DIR}"
chmod 700 -- "${MULETRACE_BACKUP_DIR}"
work_dir="$(mktemp -d "${MULETRACE_BACKUP_DIR}/.muletrace-backup.XXXXXX")"
trap 'rm -rf -- "${work_dir}"' EXIT

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
filename="muletrace-${timestamp}.dump.age"
final_path="${MULETRACE_BACKUP_DIR}/${filename}"
plain_path="${work_dir}/muletrace.dump"
encrypted_path="${work_dir}/${filename}"
checksum_path="${work_dir}/${filename}.sha256"

[[ ! -e "${final_path}" && ! -e "${final_path}.sha256" ]] || {
    echo "Refusing to overwrite an existing backup." >&2
    exit 2
}

docker compose \
    --project-name muletrace \
    --env-file "${MULETRACE_ENV_FILE}" \
    --file "${repo_root}/docker-compose.prod.yml" \
    exec -T postgres-prod sh -c \
    'export PGPASSWORD="$(cat /run/secrets/postgres_password)"; exec pg_dump --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --format=custom --no-owner --no-privileges' \
    > "${plain_path}"

[[ -s "${plain_path}" ]] || { echo "PostgreSQL produced an empty backup." >&2; exit 1; }
docker compose \
    --project-name muletrace \
    --env-file "${MULETRACE_ENV_FILE}" \
    --file "${repo_root}/docker-compose.prod.yml" \
    exec -T postgres-prod pg_restore --list - < "${plain_path}" > /dev/null

age --encrypt --recipient "${MULETRACE_BACKUP_AGE_RECIPIENT}" \
    --output "${encrypted_path}" "${plain_path}"
[[ -s "${encrypted_path}" ]] || { echo "Encrypted backup is empty." >&2; exit 1; }

digest="$(sha256sum "${encrypted_path}" | cut -d ' ' -f 1)"
printf '%s  %s\n' "${digest}" "${filename}" > "${checksum_path}"
chmod 600 -- "${encrypted_path}" "${checksum_path}"
mv -- "${encrypted_path}" "${final_path}"
mv -- "${checksum_path}" "${final_path}.sha256"

echo "Encrypted PostgreSQL backup created: ${final_path}"
echo "SHA-256: ${digest}"
