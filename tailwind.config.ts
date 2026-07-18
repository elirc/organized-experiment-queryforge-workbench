import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#11203b",
        mist: "#eaf1ff",
        signal: "#0f766e",
        ember: "#9a3412",
        sand: "#f6efe4"
      },
      boxShadow: {
        panel: "0 22px 60px rgba(17, 32, 59, 0.08)"
      }
    }
  },
  plugins: []
};

export default config;
