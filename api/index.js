const { NestFactory } = require("@nestjs/core");
const { ValidationPipe } = require("@nestjs/common");
const { AppModule } = require("../backend/dist/app.module");
let ready;

async function initialize() {
  const app = await NestFactory.create(AppModule, { abortOnError: false, logger: false });
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true, forbidNonWhitelisted: true, transform: true,
  }));
  await app.init();
  return app.getHttpAdapter().getInstance();
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  let handler;
  try {
    if (!process.env.DATABASE_URL || !process.env.JWT_SECRET ||
        !process.env.HMS_BRANCH) throw Error("Unconfigured");
    ready ||= initialize();
    handler = await ready;
  } catch {
    ready = undefined;
    res.statusCode = 503;
    return res.end("HMS Pro service unavailable");
  }
  req.url = req.url.replace(/^\/api(?=\/)/, "");
  return handler(req, res);
};
