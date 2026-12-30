import "reflect-metadata";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });

  app.set("trust proxy", 1);

  app.useBodyParser("json", { limit: "5mb" });
  app.useBodyParser("urlencoded", { extended: true, limit: "5mb" });

  app.setGlobalPrefix("api");

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const isProduction = process.env.NODE_ENV === "production";
  const configuredOrigins = process.env.CORS_ORIGINS;

  const parsedOrigins = configuredOrigins
    ? configuredOrigins
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    : [];

  if (isProduction && parsedOrigins.length === 0) {
    throw new Error("CORS_ORIGINS must be explicitly configured in production.");
  }

  const allowedOrigins =
    parsedOrigins.length > 0
      ? parsedOrigins
      : [
          "http://localhost:5173",
          "http://127.0.0.1:5173",
          "http://localhost:3000",
          "http://127.0.0.1:3000",
        ];

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Client-Platform",
    ],
  });

  if (!isProduction || process.env.SWAGGER_ENABLED === "true") {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("2027 Map API")
      .setDescription("REST API documentation for the 2027 Map")
      .setVersion("1.0.0")
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);

    SwaggerModule.setup("docs", app, document);
  }

  // Serve the built React SPA from the same server/port (3000) in AI Studio.
  const frontendDist = resolve(__dirname, "../../frontend/dist");
  const indexHtml = join(frontendDist, "index.html");

  if (existsSync(indexHtml)) {
    app.useStaticAssets(frontendDist, { index: false });

    const expressApp = app.getHttpAdapter().getInstance();
    expressApp.use((req: any, res: any, next: any) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        return next();
      }

      const reqPath: string = req.path || "";
      if (
        reqPath === "/api" ||
        reqPath.startsWith("/api/") ||
        reqPath === "/docs" ||
        reqPath.startsWith("/docs/")
      ) {
        return next();
      }

      return res.sendFile(indexHtml);
    });
  }

  const port = Number(process.env.PORT) || 3000;

  await app.listen(port, "0.0.0.0");

  console.log(`2027 Map running on http://0.0.0.0:${port}`);
}

bootstrap();
