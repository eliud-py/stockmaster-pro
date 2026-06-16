import { defineConfig } from 'prisma/config';

export default defineConfig({
  datasource: {
    url: 'sqlserver://AGUILA;port=1433;database=StockPro;user=stockuser;password=Stock2024!;trustServerCertificate=true'
  }
});