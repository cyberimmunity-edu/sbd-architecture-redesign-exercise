# Моделирование СКИБ — единая точка входа для сборки, тестирования и запуска
# (раздел 10.3 ТЗ). Цель без аргументов — help. Тела целей могут уточняться,
# перечень закреплён ТЗ. Контейнерный рантайм переопределяется переменной
# DOCKER (например: make docker-build DOCKER=podman).

DOCKER ?= docker
IMAGE  ?= skib-lab
TAG    ?= 0.03.02u
PORT   ?= 8080
BASE_PATH ?= /
# Базовый образ этапа сборки Dockerfile (запасной вариант — node:22-slim).
NODE_IMAGE ?= node:22-alpine
# Имя архива поставки (исходники + документация и отчёты в docs/).
SKIB_ZIP ?= skib-lab-$(TAG)-src.zip
# Аргументы для выборочного запуска Vitest: make test-unit-target TEST_ARGS="tests/unit/sequence.test.ts"
TEST_ARGS ?=

.PHONY: help install dev build preview lint test-unit test-unit-target test-unit-coverage \
        test-e2e test-e2e-firefox test-perf test-cli test quick check check-makefile check-sdd cli zip docker-build docker-run docker-start docker-stop \
        docker-logs docker-shell clean distclean

help: ## список целей (по умолчанию)
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk -F':.*?## ' '{printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2}'

install: ## установка зависимостей (npm ci)
	npm ci

dev: ## dev-сервер приложения, порт PORT (по умолчанию 3000)
	npm run dev

build: ## производственная сборка (статический каталог out/)
	npm run build

preview: ## локальный запуск собранной версии, порт PORT (по умолчанию 4173)
	npx --yes serve out -s -l $${PORT:-4173}

lint: ## eslint, проверка типов tsc --noEmit
	npx tsc --noEmit
	npm run lint

test-unit: ## все unit-тесты Vitest (быстрый контур)
	npm run test:unit

test-unit-target: ## выборочные unit-тесты: make test-unit-target TEST_ARGS="tests/unit/sequence.test.ts"
	npm run test:unit -- $(TEST_ARGS)

test-unit-coverage: ## unit-тесты с отчётом покрытия и порогами 11.2
	npm run test:unit:coverage

test-e2e: ## E2E-тесты Playwright (webServer использует dev-сервер, порт PORT, по умолчанию 3000)
	npm run test:e2e

test-e2e-firefox: ## Firefox smoke-приёмка Э-01/Э-03/Э-04 (Playwright Firefox должен быть установлен)
	npx playwright test tests/e2e/load.spec.ts --config=playwright.firefox.config.ts

test-perf: ## E2E-тест производительности против ПРОИЗВОДСТВЕННОЙ сборки (next build, затем serve out, порт PORT, по умолчанию 3100)
	npm run build
	npx playwright test --config=playwright.perf.config.ts

test-cli: ## интеграционные CLI-тесты «skib» без vitest (processes/stdout/коды возврата)
	node tests/cli/run.mjs

test: ## test-unit затем test-e2e
	npm test

quick: ## быстрый локальный контур агента: SDD, lint, CLI, unit (без E2E/perf)
	$(MAKE) check-makefile
	$(MAKE) check-sdd
	$(MAKE) lint
	$(MAKE) cli
	$(MAKE) test-cli
	$(MAKE) test-unit
	$(MAKE) test-unit-coverage

check: ## полный quality gate: quick-проверки, E2E и performance (локально и в GitHub CI)
	$(MAKE) quick
	$(MAKE) test-e2e
	$(MAKE) test-perf

check-makefile: ## синтаксическая проверка Makefile — сухой прогон всех целей (правило проекта)
	$(MAKE) --no-print-directory -n help install dev build preview lint test-unit test-unit-target test-unit-coverage test-e2e test-e2e-firefox test-cli test check-sdd cli zip docker-build docker-run docker-start docker-stop docker-logs docker-shell clean distclean > /dev/null
	@echo "Makefile: синтаксис и табуляция в порядке (сухой прогон целей прошёл)."

check-sdd: ## SDD-артефакты: конституция, SSOT-реестр, навыки, шаблоны, заявки, спецификации, ссылки (offline, детерминированно)
	node scripts/check_sdd.mjs --selftest

cli: ## смоук CLI «skib» — движок без браузера (Node ≥ 24, v0.03.01)
	NODE_OPTIONS=--no-warnings node cli/skib.mjs version
	NODE_OPTIONS=--no-warnings node cli/skib.mjs validate samples/robot/state.yaml | grep -q '"ok":true'
	NODE_OPTIONS=--no-warnings node cli/skib.mjs metrics samples/robot/state.yaml | grep -q '"systemCost":486'
	NODE_OPTIONS=--no-warnings node cli/skib.mjs metrics samples/vessel/state.yaml | grep -q '"systemCost":943'
	@echo "CLI: смоук-проверка прошла (version, validate, metrics = 486/943)."

zip: ## упаковать исходники, документацию и отчёты (docs/) в $(SKIB_ZIP)
	@command -v zip >/dev/null 2>&1 || { echo "Утилита zip не найдена (пакет zip)."; exit 1; }
	rm -f $(SKIB_ZIP)
	zip -q -r $(SKIB_ZIP) src cli samples tests docs public nginx scripts .agents .specify .github \
                .dockerignore .gitignore .nvmrc AGENTS.md CHANGELOG.md Caddyfile Dockerfile LICENSE \
                Makefile README.md components.json docker-compose.yml eslint.config.mjs \
                next.config.ts package.json package-lock.json playwright.config.ts \
                playwright.firefox.config.ts playwright.perf.config.ts postcss.config.mjs tsconfig.json vitest.config.ts
	@echo "Архив собран: $(SKIB_ZIP) (отчёты — в docs/ в формате Markdown)"

docker-build: ## сборка образа $(IMAGE):$(TAG) с аргументами BASE_PATH, NODE_IMAGE
	@command -v $(DOCKER) >/dev/null 2>&1 || { echo "Контейнерный рантайм «$(DOCKER)» не найден. Установите Docker Engine 24+ или Podman 4+, либо вызовите с DOCKER=podman."; exit 1; }
	$(DOCKER) build --build-arg NODE_IMAGE=$(NODE_IMAGE) --build-arg APP_VERSION=$(TAG) --build-arg BASE_PATH=$(BASE_PATH) -t $(IMAGE):$(TAG) .

docker-run: ## запуск образа на переднем плане, порт $(PORT)
	@command -v $(DOCKER) >/dev/null 2>&1 || { echo "Контейнерный рантайм «$(DOCKER)» не найден."; exit 1; }
	$(DOCKER) run --rm -p $(PORT):8080 $(IMAGE):$(TAG)

docker-start: ## запуск в фоне с именем контейнера skib-lab
	@command -v $(DOCKER) >/dev/null 2>&1 || { echo "Контейнерный рантайм «$(DOCKER)» не найден."; exit 1; }
	$(DOCKER) run -d --name skib-lab -p $(PORT):8080 $(IMAGE):$(TAG)

docker-stop: ## остановка и удаление контейнера skib-lab
	@command -v $(DOCKER) >/dev/null 2>&1 || { echo "Контейнерный рантайм «$(DOCKER)» не найден."; exit 1; }
	$(DOCKER) rm -f skib-lab

docker-logs: ## логи контейнера skib-lab
	@command -v $(DOCKER) >/dev/null 2>&1 || { echo "Контейнерный рантайм «$(DOCKER)» не найден."; exit 1; }
	$(DOCKER) logs -f skib-lab

docker-shell: ## оболочка sh в контейнере для диагностики
	@command -v $(DOCKER) >/dev/null 2>&1 || { echo "Контейнерный рантайм «$(DOCKER)» не найден."; exit 1; }
	$(DOCKER) exec -it skib-lab sh

clean: ## удаление артефактов сборки и отчётов
	rm -rf out coverage playwright-report test-results .next

distclean: ## clean плюс удаление node_modules
	$(MAKE) clean
	rm -rf node_modules
