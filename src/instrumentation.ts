export async function register() {
  // 只在 Node.js 运行时中执行
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { server } = await import("./server");
      await server();
    } catch (error) {
      console.error("❌ Failed to register server instrumentation:", error);
    }
  }
}
