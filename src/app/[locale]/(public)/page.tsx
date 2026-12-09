import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FeatureGrid } from "@/features/landing/FeatureGrid";
import { Hero } from "@/features/landing/Hero";
import { HeroDemo } from "@/features/landing/HeroDemo";
import { HowItWorks } from "@/features/landing/HowItWorks";
import { HowScenes } from "@/features/landing/HowScenes";
import { LandingMotion } from "@/features/landing/LandingMotion";
import { Marquee } from "@/features/landing/Marquee";
import { JsonLd } from "@/features/public/JsonLd";
import { routing } from "@/i18n/routing";
import {
  organizationJsonLd,
  publicPageMetadata,
  webApplicationJsonLd,
  websiteJsonLd,
} from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "meta" });
  return publicPageMetadata({
    locale,
    path: "",
    title: t("landing.title"),
    description: t("landing.description"),
    ogAlt: t("og.alt"),
    absoluteTitle: true,
  });
}

export default async function LandingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("landing");
  const meta = await getTranslations("meta");
  const description = meta("landing.description");
  const steps = ["step1", "step2", "step3"].map((key) => ({
    title: t(`how.${key}.title`),
    body: t(`how.${key}.body`),
  }));
  const features = ["meanings", "youtube", "collections", "srs", "languages"].map((key) => ({
    title: t(`features.${key}.title`),
    body: t(`features.${key}.body`),
  }));

  return (
    <>
      <JsonLd data={websiteJsonLd({ locale, description })} />
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={webApplicationJsonLd({ locale, description })} />
      <Marquee />
      <Hero
        locale={locale}
        title={t("hero.title")}
        tagline={t("tagline")}
        ctaLabel={t("cta")}
        loginLabel={t("login")}
        aside={
          <HeroDemo
            locale={locale}
            labels={{
              alt: t("demo.alt"),
              passageLabel: t("demo.passageLabel"),
              saved: t("demo.saved"),
              pause: t("demo.pause"),
              play: t("demo.play"),
            }}
          />
        }
      />
      <HowItWorks title={t("how.title")} steps={steps} scenes={HowScenes} />
      <FeatureGrid title={t("features.title")} features={features} />
      <LandingMotion />
    </>
  );
}
