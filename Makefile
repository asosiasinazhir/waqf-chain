.PHONY: dev build test lint db-up db-down db-generate db-migrate db-deploy db-seed db-studio clean install cli api dashboard

install:
	pnpm install
	pnpm db:generate

dev:
	docker compose up -d
	pnpm dev

db-up:
	docker compose up -d db storage

db-down:
	docker compose down

db-generate:
	pnpm db:generate

db-migrate:
	pnpm db:migrate

db-deploy:
	pnpm db:deploy

db-seed:
	pnpm db:seed

db-studio:
	pnpm db:studio

build:
	pnpm build

test:
	pnpm test

lint:
	pnpm lint

clean:
	docker compose down -v
	rm -rf apps/*/dist packages/*/dist apps/*/.next

cli:
	pnpm cli

api:
	pnpm api

dashboard:
	pnpm dashboard
