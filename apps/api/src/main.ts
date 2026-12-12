import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { configureApp } from "./setup.js";

async function bootstrap() {
  const app = configureApp(await NestFactory.create(AppModule, { bodyParser: false }));
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  console.log(`Kámoš API běží na http://localhost:${port}/v1`);
}
void bootstrap();
