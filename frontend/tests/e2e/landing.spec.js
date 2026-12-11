import { test, expect } from "@playwright/test";

test("landing page loads and exposes main navigation", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).not.toBeEmpty();
  await expect(page.locator("#main-content")).toBeAttached();
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeAttached();
});

test("offers phone OTP sign-in without email or password options", async ({ page }) => {
  let otpRequest;
  await page.route("**/auth/v1/otp**", async (route) => {
    otpRequest = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({}),
    });
  });
  await page.route(/\/assets\/App-[^/]+\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });

  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Sign in with phone" }))
    .toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("status", { name: "Loading Campus Ghana" })).not.toBeVisible();
  await expect(page.getByRole("textbox", { name: "Ghana phone number" }))
    .toHaveAttribute("placeholder", "024 123 4567");
  await expect(page.getByRole("button", { name: /Admin Email|Gmail|Google/i })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: /email address/i })).toHaveCount(0);
  await expect(page.getByLabel(/password/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create an account" })).toBeVisible();
  await page.getByRole("textbox", { name: "Ghana phone number" }).fill("024 123 4567");
  await page.getByRole("button", { name: "Send sign-in code" }).click();
  await expect(page.getByRole("heading", { name: "Verify your phone" })).toBeVisible();
  expect(otpRequest.phone).toBe("+233241234567");
  expect(otpRequest.create_user).toBe(false);
  await expect(page.getByLabel(/password/i)).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Email address or Student ID" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Install CampusGhana" })).toBeVisible();
  const installAppearsBeforeLogin = await page.locator(".landing-box").evaluate((box) => {
    const children = [...box.children];
    return children.indexOf(box.querySelector(".landing-install-wrap"))
      < children.indexOf(box.querySelector(".phone-otp-panel"));
  });
  expect(installAppearsBeforeLogin).toBe(true);
  const installAlignment = await page.locator(".landing-box").evaluate((box) => {
    const card = box.getBoundingClientRect();
    const button = box.querySelector(".landing-install-btn").getBoundingClientRect();
    return Math.abs((card.left + card.right) / 2 - (button.left + button.right) / 2);
  });
  expect(installAlignment).toBeLessThan(2);
});

test("keeps an existing phone account signed in after OTP verification", async ({ page }) => {
  const phone = "+233241234567";
  const authUser = {
    id: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    email: null,
    phone: "233241234567",
    phone_confirmed_at: "2026-12-08T10:00:00.000Z",
    app_metadata: { provider: "phone", providers: ["phone"] },
    user_metadata: {
      campus_student_profile_complete: true,
      campus_student_password_changed: true,
      full_name: "Student",
    },
    identities: [],
  };
  await page.route("**/auth/v1/otp**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await page.route("**/auth/v1/verify**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        access_token: "phone-signin-access-token",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "phone-signin-refresh-token",
        user: authUser,
      }),
    });
  });
  await page.route("**/rest/v1/profiles**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 100));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ id: authUser.id, role: "student", full_name: "Student" }),
    });
  });
  await page.route("**/rest/v1/students**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 100));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "b2e31db9-4c12-4aa3-a42a-d5368ae744f0",
        index_number: "CG-NA011226001",
        index: "CG-NA011226001",
        full_name: "Student",
        display_name: "Student",
      }),
    });
  });
  let socialUsername = "";
  await page.route("**/rest/v1/campus_social_profiles**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(socialUsername
        ? { user_id: authUser.id, display_name: "Student", username: socialUsername }
        : null),
    });
  });
  await page.route("**/rest/v1/rpc/set_campus_social_username", async (route) => {
    socialUsername = route.request().postDataJSON().p_username;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(socialUsername),
    });
  });
  await page.route("**/rest/v1/user_preferences**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "null" });
  });

  await page.goto("/");
  await page.getByRole("textbox", { name: "Ghana phone number" }).fill("024 123 4567");
  await page.getByRole("button", { name: "Send sign-in code" }).click();
  await page.getByRole("textbox", { name: "Six-digit verification code" }).fill("123456");
  await page.getByRole("button", { name: "Verify and sign in" }).click();

  await expect(page.getByRole("heading", { name: "Choose your username" })).toBeVisible();
  await page.getByLabel("Username").fill("ama_student");
  await page.getByRole("button", { name: "Save username" }).click();
  await expect(page.getByRole("heading", { name: "Choose your username" })).toHaveCount(0);
  expect(socialUsername).toBe("ama_student");
  await expect(page.getByText(/student id/i)).toHaveCount(0);
  await expect(page.locator(".phone-otp-panel")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Sign in with phone" })).toHaveCount(0);
});

test("keeps account signup focused and avoids duplicate consent", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();

  await expect(page.getByRole("heading", { name: "Create your account" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Sign up with phone" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Ghana phone number" })).toBeVisible();
  const signupCard = await page.locator(".landing-box").boundingBox();
  expect(signupCard).not.toBeNull();
  expect(signupCard.width).toBeGreaterThanOrEqual(520);
  await expect(page.getByRole("button", { name: /Gmail|Google/i })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: /email address/i })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "I agree to the Terms of Use and Privacy Notice." })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Legal information" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to sign in" })).toBeVisible();
});

test("creates a phone-auth account after OTP verification without asking for a password", async ({ page }) => {
  let otpRequest;
  let userUpdate;
  let currentUserMetadata = {};
  const registrationRequests = [];
  const phone = "+233241234567";
  const authUser = {
    id: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    aud: "authenticated",
    role: "authenticated",
    email: null,
    phone: "233241234567",
    phone_confirmed_at: "2026-12-08T10:00:00.000Z",
    app_metadata: { provider: "phone", providers: ["phone"] },
    user_metadata: {},
    identities: [],
    created_at: "2026-12-08T10:00:00.000Z",
    updated_at: "2026-12-08T10:00:00.000Z",
  };
  await page.route("**/auth/v1/otp**", async (route) => {
    otpRequest = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({}),
    });
  });
  await page.route("**/auth/v1/verify**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        access_token: "phone-signup-access-token",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "phone-signup-refresh-token",
        user: authUser,
      }),
    });
  });
  await page.route("**/rest/v1/profiles**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "null" });
  });
  await page.route("**/auth/v1/user**", async (route) => {
    if (route.request().method() !== "GET") {
      userUpdate = route.request().postDataJSON();
      currentUserMetadata = { ...currentUserMetadata, ...userUpdate.data };
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...authUser,
        user_metadata: currentUserMetadata,
      }),
    });
  });
  await page.route("**/functions/v1/register-student", async (route) => {
    const body = route.request().postDataJSON();
    registrationRequests.push(body);
    if (body.action === "complete") {
      currentUserMetadata = {
        ...currentUserMetadata,
        campus_student_profile_complete: true,
        full_name: "Student",
      };
    }
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify(body.action === "provision"
        ? { account_created: true }
        : { student_id: "ASH-123456" }),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByRole("textbox", { name: "Ghana phone number" }).fill("024 123 4567");
  await page.getByRole("checkbox", { name: "I agree to the Terms of Use and Privacy Notice." }).check();
  await page.getByRole("button", { name: "Send verification code" }).click();

  await expect(page.getByRole("heading", { name: "Verify your phone" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Six-digit verification code" })).toBeVisible();
  expect(otpRequest.phone).toBe(phone);
  expect(otpRequest.data.campus_phone_signup).toBe(true);

  await page.getByRole("textbox", { name: "Six-digit verification code" }).fill("123456");
  await page.getByRole("button", { name: "Verify phone" }).click();
  await expect(page.getByRole("heading", { name: "Complete your student profile" })).toBeVisible();
  await expect.poll(() => registrationRequests.length).toBe(1);
  expect(registrationRequests[0].action).toBe("provision");
  await expect(page.getByText(phone)).toBeVisible();
  await expect(page.getByLabel(/password/i)).toHaveCount(0);
  await expect(page.getByLabel("Full name")).toHaveCount(0);
  await expect(page.getByLabel("Gender")).toHaveCount(0);
  await expect(page.getByLabel("Region")).toHaveCount(0);
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await page.getByLabel("Date of birth").fill("1990-01-01");
  await page.getByRole("button", { name: "Finish student profile" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Choose a username.");
  await page.getByRole("button", { name: "OK" }).click();
  await page.getByLabel("Username").fill("@Ama_Student24");
  await page.getByRole("button", { name: "Finish student profile" }).click();

  await expect(page.getByRole("heading", { name: "Your account is ready" })).toBeVisible();
  await expect(page.getByText("Student ID", { exact: true })).toHaveCount(0);
  expect(userUpdate).not.toHaveProperty("password");
  expect(registrationRequests[1].action).toBe("complete");
  expect(registrationRequests[1].phone).toBe(phone);
  expect(registrationRequests[1].username).toBe("ama_student24");
  expect(registrationRequests[1].dateOfBirth).toBe("1990-01-01");
  expect(registrationRequests[1]).not.toHaveProperty("fullName");
  expect(registrationRequests[1]).not.toHaveProperty("gender");
  expect(registrationRequests[1]).not.toHaveProperty("region");
  expect(registrationRequests[1]).not.toHaveProperty("photoDataUrl");
  expect(registrationRequests[1]).not.toHaveProperty("password");
});

test("keeps verified phone signup on profile setup when provisional creation is rejected", async ({ page }) => {
  const phone = "+233241234567";
  const authUser = {
    id: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    email: null,
    phone: "233241234567",
    phone_confirmed_at: "2026-12-08T10:00:00.000Z",
    app_metadata: { provider: "phone", providers: ["phone"] },
    user_metadata: {},
    identities: [],
  };
  let userMetadata = {};
  await page.route("**/auth/v1/otp**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await page.route("**/auth/v1/verify**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        access_token: "phone-signup-access-token",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "phone-signup-refresh-token",
        user: authUser,
      }),
    });
  });
  await page.route("**/auth/v1/user**", async (route) => {
    if (route.request().method() !== "GET") {
      userMetadata = { ...userMetadata, ...route.request().postDataJSON().data };
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ...authUser, user_metadata: userMetadata }),
    });
  });
  await page.route("**/functions/v1/register-student", async (route) => {
    await route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({ error: "Student account provisioning was rejected." }),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByRole("textbox", { name: "Ghana phone number" }).fill("024 123 4567");
  await page.getByRole("checkbox", { name: "I agree to the Terms of Use and Privacy Notice." }).check();
  await page.getByRole("button", { name: "Send verification code" }).click();
  await page.getByRole("textbox", { name: "Six-digit verification code" }).fill("123456");
  await page.getByRole("button", { name: "Verify phone" }).click();

  await expect(page.getByRole("heading", { name: "Complete your student profile" })).toBeVisible();
  await expect(page.getByLabel("Date of birth")).toBeVisible();
  await expect(page.getByRole("alertdialog")).toContainText("Student account provisioning was rejected.");
});

test("keeps the phone form when Supabase rejects an ambiguous SMS send", async ({ page }) => {
  await page.route("**/auth/v1/otp**", async (route) => {
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ message: "Invalid payload sent to hook" }),
    });
  });

  await page.goto("/");
  await page.getByRole("textbox", { name: "Ghana phone number" }).fill("0241234567");
  await page.getByRole("button", { name: "Send sign-in code" }).click();
  await expect(page.getByRole("heading", { name: "Sign in with phone" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Six-digit verification code" })).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(/delivery could not be confirmed/i);
  await expect(page.getByRole("alert")).toHaveCount(0);

  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByRole("textbox", { name: "Ghana phone number" }).fill("0241234567");
  await page.getByRole("checkbox", { name: "I agree to the Terms of Use and Privacy Notice." }).check();
  await page.getByRole("button", { name: "Send verification code" }).click();
  await expect(page.getByRole("heading", { name: "Sign up with phone" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Six-digit verification code" })).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(/delivery could not be confirmed/i);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("keeps sign-in and signup within common mobile viewport widths", async ({ page }) => {
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 760 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Sign in with phone" }))
      .toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: /Admin Email|Gmail|Google/i })).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: /email address/i })).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: "Ghana phone number" })).toBeVisible();
    await expect(page.getByLabel(/password/i)).toHaveCount(0);

    const signInLayout = await page.evaluate(() => ({
      documentWidth: document.documentElement.scrollWidth,
      card: document.querySelector(".landing-box").getBoundingClientRect().toJSON(),
    }));
    expect(signInLayout.documentWidth).toBeLessThanOrEqual(width);
    expect(signInLayout.card.left).toBeGreaterThanOrEqual(0);
    expect(signInLayout.card.right).toBeLessThanOrEqual(width);

    await page.getByRole("button", { name: "Create an account" }).click();
    await expect(page.getByRole("heading", { name: "Sign up with phone" })).toBeVisible();
    const signupCard = await page.locator(".landing-box").boundingBox();
    expect(signupCard).not.toBeNull();
    expect(signupCard.x).toBeGreaterThanOrEqual(0);
    expect(signupCard.x + signupCard.width).toBeLessThanOrEqual(width);
  }
});

test("shows install guidance when the browser has no native PWA prompt", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Install CampusGhana" }).click();
  await expect(page.locator("#landing-install-help")).toBeVisible();
});

test("captures the native install prompt before app modules load", async ({ page }) => {
  let releaseEntryModule;
  const entryModulePaused = new Promise((resolve) => {
    releaseEntryModule = resolve;
  });
  await page.route(/\/assets\/index-[^/]+\.js$/, async (route) => {
    await entryModulePaused;
    await route.continue();
  });

  await page.goto("/", { waitUntil: "commit" });
  await page.waitForFunction(() => window.__campusInstallCaptureReady === true);
  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    event.prompt = () => {
      window.__campusInstallPromptOpened = true;
    };
    event.userChoice = Promise.resolve({ outcome: "accepted" });
    window.dispatchEvent(event);
  });
  releaseEntryModule();

  await page.getByRole("button", { name: "Install CampusGhana" }).click();
  await expect.poll(() => page.evaluate(() => window.__campusInstallPromptOpened)).toBe(true);
});

test("uses a prompt captured just before the landing effect subscribes", async ({ page }) => {
  await page.addInitScript(() => {
    const addEventListener = window.addEventListener.bind(window);
    let dispatched = false;
    window.addEventListener = (type, listener, options) => {
      if (type === "campus-pwa-install-prompt-ready" && !dispatched) {
        dispatched = true;
        const event = new Event("beforeinstallprompt", { cancelable: true });
        event.prompt = () => {
          window.__campusInstallPromptOpened = true;
        };
        event.userChoice = Promise.resolve({ outcome: "accepted" });
        window.dispatchEvent(event);
      }
      addEventListener(type, listener, options);
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Install CampusGhana" }).click();
  await expect.poll(() => page.evaluate(() => window.__campusInstallPromptOpened)).toBe(true);
});

test("shows an update action on the install button for installed apps", async ({ page }) => {
  await page.addInitScript(() => {
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) => query === "(display-mode: standalone)"
      ? { matches: true }
      : matchMedia(query);
  });
  await page.goto("/");
  await page.getByRole("heading", { name: "Sign in with phone" }).waitFor();
  await page.evaluate(() => {
    window.__campusUpdateMessages = [];
    const worker = {
      postMessage: (message) => window.__campusUpdateMessages.push(message.type),
    };
    window.dispatchEvent(new CustomEvent("campus-pwa-update-ready", { detail: { worker } }));
  });

  const updateButton = page.getByRole("button", { name: "Update CampusGhana" });
  await expect(updateButton).toBeVisible();
  await updateButton.click();
  await expect.poll(() => page.evaluate(() => window.__campusUpdateMessages)).toEqual(["SKIP_WAITING"]);
});
