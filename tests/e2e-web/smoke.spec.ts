import { expect, test } from "@playwright/test";

test.describe("ESmash Web @smoke", () => {
  test("@smoke login screen renders Email+Password and Create account without removed auth flows", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText("Sign in", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Create account", { exact: true })).toBeVisible();
    await expect(page.getByText("Magic link", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Continue with Google", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Forgot password?", { exact: true })).toHaveCount(0);
  });

  test("@smoke /auth/callback route serves cleanly without 404", async ({ request }) => {
    const response = await request.get("/auth/callback");
    expect(response.status()).toBeLessThan(400);
  });

  test("@smoke API /health/ready reports Postgres and Redis up when API_URL is set", async ({
    request,
  }) => {
    const apiUrl = process.env.API_URL;
    test.skip(!apiUrl, "API_URL not provided for web-only smoke run");

    const res = await request.get(`${apiUrl!.replace(/\/+$/, "")}/health/ready`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      status: "ready",
      postgres: "up",
      redis: "up",
    });
  });
});
