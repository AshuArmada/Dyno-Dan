import react from "@vitejs/plugin-react";

export default {
  base: "./",
  plugins: [react()],
  test: {
    environment: "jsdom",
    clearMocks: true,
  },
};
