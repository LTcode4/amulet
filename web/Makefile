# 撰寫 Makefile

# 顯示所有指令
help:
	@echo "可用的指令:"
	@echo "make deploy-stg - 部署到 Staging 環境"
	@echo "make deploy-prd - 部署到 Prodcution 環境"

# 部署到 Staging 環境
deploy-stg:
	npm run build:staging
	aws s3 sync dist/spa s3://preview-amulet.web-interactive.org --delete
	# index.html 不快取，部署後使用者馬上拿到新版（assets 檔名有 hash，可長期快取）
	aws s3 cp dist/spa/index.html s3://preview-amulet.web-interactive.org/index.html --cache-control "no-cache" --content-type "text/html"

deploy-prd:
	npm run build:production
	aws s3 sync dist/spa s3://amulet.web-interactive.org --delete
	# index.html 不快取，部署後使用者馬上拿到新版（assets 檔名有 hash，可長期快取）
	aws s3 cp dist/spa/index.html s3://amulet.web-interactive.org/index.html --cache-control "no-cache" --content-type "text/html"
