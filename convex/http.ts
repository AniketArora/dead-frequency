import { httpRouter } from "convex/server";
import { Webhook } from "svix";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
const router = httpRouter();
router.route({
  path: "/clerk",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.CLERK_WEBHOOK_SECRET;
    if (!secret) return new Response(null, { status: 503 });
    let event;
    try {
      const body = await request.text();
      new Webhook(secret).verify(
        body,
        Object.fromEntries(request.headers.entries()),
      );
      event = JSON.parse(body);
    } catch {
      return new Response(null, { status: 400 });
    }
    if (event.type === "user.deleted")
      await ctx.runMutation(internal.game.erase, { owner: event.data.id });
    return new Response(null, { status: 204 });
  }),
});
export default router;
