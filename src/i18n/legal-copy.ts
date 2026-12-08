import type { Locale } from './config';

type LegalCopy = { badge: string; title: string; subtitle: string; sections: readonly (readonly [string, string])[] };

// Localized fallbacks retain the same CMS keys and the supplied Dutch terms.
const copy: Record<'en' | 'de' | 'fr', Record<string, LegalCopy>> = {
  en: {
    privacy: {
      badge: 'Privacy policy', title: 'How we handle your data',
      subtitle: 'We handle the personal data of our customers and business partners with care. Read how we do this below.',
      sections: [
        ['Data controller', 'Krekelberg Nautic B.V., located at {address}, is the controller responsible for the processing of personal data described in this privacy policy.'],
        ['What data we process', 'We process your contact details, boat details, payment information and any documents you upload to the customer portal. We also store interactions such as appointments, invoices and support messages.'],
        ['Legal grounds for processing', 'We process data to perform the agreement (Article 6(1)(b) GDPR), to comply with legal obligations (point (c)) and on the basis of a legitimate interest in improving our services (point (f)).'],
        ['Retention periods', 'We retain invoicing data for at least 7 years in accordance with tax legislation. Other personal data is retained as long as necessary for the stated purposes or the statutory retention period.'],
        ['Your rights', 'You have the right to access, correct or request deletion of your data. Send a request to privacy@krekelberg-nautic.nl. We respond within four weeks.'],
        ['Contact', 'If you have questions about this privacy policy or complaints about how we handle your data, contact privacy@krekelberg-nautic.nl or call {phone}.'],
      ],
    },
    voorwaarden: {
      badge: 'Terms and conditions', title: 'Terms and conditions',
      subtitle: 'The general terms and conditions of Krekelberg Nautic B.V., applicable to all services and agreements.',
      sections: [
        ['Applicability', 'These general terms and conditions apply to all offers, quotations and agreements under which Krekelberg Nautic B.V. provides services or supplies products.'],
        ['Offers and quotations', 'Offers are non-binding and valid for 30 days unless otherwise stated. Prices shown online are indicative and may be adjusted in the event of substantial differences.'],
        ['Cancellation of boat lift appointments', 'Cancellation up to 24 hours before the appointment is free of charge. After that, we charge 50% of the rates; the full rate applies to no-shows.'],
        ['Storage contracts', 'Storage contracts are concluded for a full season. Early termination is possible with 30 days’ notice, with a proportional refund.'],
        ['Liability', 'Our liability is limited to the invoice amount or the amount paid under our liability insurance. Consequential loss is excluded.'],
        ['Disputes', 'Dutch law applies to all agreements. Disputes are submitted to the competent court in Roermond.'],
      ],
    },
    cookies: {
      badge: 'Cookies', title: 'Cookie policy', subtitle: 'We use cookies to improve your experience. Below we explain which cookies we use and why.',
      sections: [
        ['What are cookies?', 'Cookies are small text files that websites store in your browser. We use them to remember your preferences and analyse visits to our website.'],
        ['Functional cookies', 'Essential cookies remember, for example, your language choice (krek_locale) and session (krek_session). We do not request consent for these cookies.'],
        ['Analytics cookies', 'We use privacy-friendly analytics to measure anonymised visits. No profiling and no sale of data.'],
        ['Marketing cookies', 'We do not place third-party tracking cookies without your explicit consent through the cookie banner.'],
        ['Managing cookies', 'You can manage cookies at any time through your browser settings. Removing functional cookies may affect parts of the portal.'],
      ],
    },
  },
  de: {
    privacy: {
      badge: 'Datenschutzerklärung', title: 'Wie wir mit Ihren Daten umgehen',
      subtitle: 'Wir gehen sorgfältig mit den personenbezogenen Daten unserer Kunden und Geschäftspartner um. Nachfolgend erfahren Sie, wie wir dies tun.',
      sections: [
        ['Verantwortlicher', 'Krekelberg Nautic B.V. mit Sitz in {address} ist für die Verarbeitung personenbezogener Daten gemäß dieser Datenschutzerklärung verantwortlich.'],
        ['Welche Daten wir verarbeiten', 'Wir verarbeiten Ihre Kontaktdaten, Bootsdaten, Zahlungsinformationen und alle Dokumente, die Sie im Kundenportal hochladen. Außerdem speichern wir Interaktionen wie Termine, Rechnungen und Supportnachrichten.'],
        ['Rechtsgrundlagen der Verarbeitung', 'Wir verarbeiten Daten zur Erfüllung des Vertrags (Artikel 6 Absatz 1 Buchstabe b DSGVO), zur Erfüllung gesetzlicher Pflichten (Buchstabe c) und aufgrund eines berechtigten Interesses an der Verbesserung unserer Dienstleistungen (Buchstabe f).'],
        ['Aufbewahrungsfristen', 'Rechnungsdaten bewahren wir gemäß den steuerrechtlichen Vorschriften mindestens 7 Jahre auf. Andere personenbezogene Daten werden so lange aufbewahrt, wie es für die angegebenen Zwecke oder die gesetzliche Aufbewahrungsfrist erforderlich ist.'],
        ['Ihre Rechte', 'Sie haben das Recht, Ihre Daten einzusehen, berichtigen oder löschen zu lassen. Senden Sie dazu eine Anfrage an privacy@krekelberg-nautic.nl. Wir antworten innerhalb von vier Wochen.'],
        ['Kontakt', 'Bei Fragen zu dieser Datenschutzerklärung oder Beschwerden über unseren Umgang mit Ihren Daten wenden Sie sich an privacy@krekelberg-nautic.nl oder rufen Sie {phone} an.'],
      ],
    },
    voorwaarden: {
      badge: 'Allgemeine Geschäftsbedingungen', title: 'Allgemeine Geschäftsbedingungen',
      subtitle: 'Die allgemeinen Geschäftsbedingungen der Krekelberg Nautic B.V. gelten für alle Dienstleistungen und Verträge.',
      sections: [
        ['Geltungsbereich', 'Diese allgemeinen Geschäftsbedingungen gelten für alle Angebote, Kostenvoranschläge und Verträge, bei denen Krekelberg Nautic B.V. Dienstleistungen erbringt oder Produkte liefert.'],
        ['Angebote und Kostenvoranschläge', 'Angebote sind unverbindlich und gelten 30 Tage, sofern nichts anderes angegeben ist. Online angezeigte Preise sind Richtpreise und können bei wesentlichen Abweichungen angepasst werden.'],
        ['Stornierung von Kranterminen', 'Eine Stornierung bis 24 Stunden vor dem Termin ist kostenlos. Danach berechnen wir 50% der Tarife; bei Nichterscheinen gilt der volle Tarif.'],
        ['Lagerverträge', 'Lagerverträge werden für eine vollständige Saison abgeschlossen. Eine vorzeitige Kündigung ist mit einer Frist von 30 Tagen und anteiliger Erstattung möglich.'],
        ['Haftung', 'Unsere Haftung ist auf den Rechnungsbetrag oder den von unserer Haftpflichtversicherung ausgezahlten Betrag begrenzt. Folgeschäden sind ausgeschlossen.'],
        ['Streitigkeiten', 'Für alle Verträge gilt niederländisches Recht. Streitigkeiten werden dem zuständigen Gericht in Roermond vorgelegt.'],
      ],
    },
    cookies: {
      badge: 'Cookies', title: 'Cookie-Erklärung', subtitle: 'Wir verwenden Cookies, um Ihre Erfahrung zu verbessern. Nachfolgend erfahren Sie, welche Cookies wir verwenden und warum.',
      sections: [
        ['Was sind Cookies?', 'Cookies sind kleine Textdateien, die Websites in Ihrem Browser speichern. Wir verwenden sie, um Ihre Einstellungen zu speichern und Besuche auf unserer Website zu analysieren.'],
        ['Funktionale Cookies', 'Unverzichtbare Cookies speichern beispielsweise Ihre Sprachwahl (krek_locale) und Sitzung (krek_session). Für diese Cookies bitten wir nicht um Zustimmung.'],
        ['Analyse-Cookies', 'Wir verwenden datenschutzfreundliche Analysen, um anonymisierte Besuche zu messen. Kein Profiling und kein Verkauf von Daten.'],
        ['Marketing-Cookies', 'Wir setzen ohne Ihre ausdrückliche Zustimmung über das Cookie-Banner keine Tracking-Cookies von Drittanbietern.'],
        ['Cookies verwalten', 'Sie können Cookies jederzeit über Ihre Browsereinstellungen verwalten. Das Entfernen funktionaler Cookies kann Teile des Portals beeinträchtigen.'],
      ],
    },
  },
  fr: {
    privacy: {
      badge: 'Politique de confidentialité', title: 'Comment nous traitons vos données',
      subtitle: 'Nous traitons avec soin les données personnelles de nos clients et partenaires commerciaux. Découvrez ci-dessous comment nous procédons.',
      sections: [
        ['Responsable du traitement', 'Krekelberg Nautic B.V., située à {address}, est responsable du traitement des données personnelles décrit dans cette politique de confidentialité.'],
        ['Données que nous traitons', 'Nous traitons vos coordonnées, les données de votre bateau, vos informations de paiement et les documents que vous téléversez sur le portail client. Nous conservons également les interactions telles que les rendez-vous, les factures et les messages d’assistance.'],
        ['Bases légales du traitement', 'Nous traitons les données pour exécuter le contrat (article 6, paragraphe 1, point b du RGPD), respecter les obligations légales (point c) et sur la base d’un intérêt légitime à améliorer nos services (point f).'],
        ['Durées de conservation', 'Nous conservons les données de facturation pendant au moins 7 ans conformément à la législation fiscale. Les autres données personnelles sont conservées aussi longtemps que nécessaire aux fins indiquées ou pendant la durée légale de conservation.'],
        ['Vos droits', 'Vous avez le droit de consulter, rectifier ou faire supprimer vos données. Envoyez votre demande à privacy@krekelberg-nautic.nl. Nous répondons dans un délai de quatre semaines.'],
        ['Contact', 'Pour toute question concernant cette politique de confidentialité ou réclamation sur le traitement de vos données, contactez privacy@krekelberg-nautic.nl ou appelez le {phone}.'],
      ],
    },
    voorwaarden: {
      badge: 'Conditions générales', title: 'Conditions générales',
      subtitle: 'Les conditions générales de Krekelberg Nautic B.V. s’appliquent à tous les services et contrats.',
      sections: [
        ['Champ d’application', 'Ces conditions générales s’appliquent à toutes les offres, devis et contrats dans le cadre desquels Krekelberg Nautic B.V. fournit des services ou des produits.'],
        ['Offres et devis', 'Les offres sont sans engagement et valables 30 jours, sauf indication contraire. Les prix affichés en ligne sont indicatifs et peuvent être adaptés en cas d’écarts importants.'],
        ['Annulation des rendez-vous de levage', 'L’annulation jusqu’à 24 heures avant le rendez-vous est gratuite. Ensuite, nous facturons 50% des tarifs ; en cas d’absence, le tarif intégral s’applique.'],
        ['Contrats d’hivernage', 'Les contrats d’hivernage sont conclus pour une saison complète. Une résiliation anticipée est possible avec un préavis de 30 jours et un remboursement au prorata.'],
        ['Responsabilité', 'Notre responsabilité est limitée au montant de la facture ou au montant versé par notre assurance responsabilité civile. Les dommages indirects sont exclus.'],
        ['Litiges', 'Le droit néerlandais s’applique à tous les contrats. Les litiges sont soumis au tribunal compétent de Roermond.'],
      ],
    },
    cookies: {
      badge: 'Cookies', title: 'Politique de cookies', subtitle: 'Nous utilisons des cookies pour améliorer votre expérience. Vous trouverez ci-dessous les cookies utilisés et leurs raisons.',
      sections: [
        ['Que sont les cookies ?', 'Les cookies sont de petits fichiers texte que les sites web enregistrent dans votre navigateur. Nous les utilisons pour mémoriser vos préférences et analyser les visites de notre site.'],
        ['Cookies fonctionnels', 'Ces cookies essentiels mémorisent notamment votre choix de langue (krek_locale) et votre session (krek_session). Nous ne demandons pas de consentement pour ces cookies.'],
        ['Cookies analytiques', 'Nous utilisons des analyses respectueuses de la vie privée pour mesurer les visites anonymisées. Aucun profilage et aucune vente de données.'],
        ['Cookies marketing', 'Nous ne déposons pas de cookies de suivi tiers sans votre consentement explicite via la bannière de cookies.'],
        ['Gérer les cookies', 'Vous pouvez gérer les cookies à tout moment dans les paramètres de votre navigateur. La suppression des cookies fonctionnels peut affecter certaines parties du portail.'],
      ],
    },
  },
};

export function legalFallback(locale: Locale, page: string, key: string, fallback: string, company: { address: string; phone: string }): string {
  if (locale === 'nl') return fallback;
  const pageCopy = copy[locale][page];
  if (!pageCopy) return fallback;
  const common = {
    en: { contents: 'Contents', updated_label: 'Last updated on', updated_on: '15 May 2026' },
    de: { contents: 'Inhaltsverzeichnis', updated_label: 'Zuletzt aktualisiert am', updated_on: '15. Mai 2026' },
    fr: { contents: 'Sommaire', updated_label: 'Dernière mise à jour le', updated_on: '15 mai 2026' },
  }[locale];
  let value = (common as Record<string, string>)[key] || (pageCopy as unknown as Record<string, string>)[key];
  const section = key.match(/^section\.(\d+)\.(heading|body\.0)$/);
  if (section) value = pageCopy.sections[Number(section[1])]?.[section[2] === 'heading' ? 0 : 1];
  return typeof value === 'string' ? value.replace(/\{(address|phone)\}/g, (_, field: 'address' | 'phone') => company[field]) : fallback;
}
