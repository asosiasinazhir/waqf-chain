.PHONY: dev build test lint db-up db-down clean install

install:
	pnpm install
	pnpm --filter @waqf/prisma db:generate

dev:
	docker compose up -d
	pnpm -r dev

db-up:
	docker compose up -d db storage

db-down:
	docker compose down

db-migrate:
	pnpm --filter @waqf/prisma db:migrate

db-studio:
	pnpm --filter @waqf/prisma db:studio

build:
	pnpm -r build

test:
	pnpm -r test

lint:
	pnpm -r lint

clean:
	docker compose down -v
	rm -rf apps/*/dist packages/*/dist apps/*/.next

cli:
	pnpm --filter @waqf/cli

api:
	pnpm --filter @waqf/api

seed:
	pnpm --filter @waqf/prisma db:seed
