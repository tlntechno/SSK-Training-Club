import type { Metadata } from "next";
import {
  BedDouble,
  CalendarDays,
  Car,
  ChevronDown,
  CircleCheckBig,
  CloudRain,
  ExternalLink,
  Lightbulb,
  MapPinned,
  Sparkles,
  Utensils,
  WalletCards,
  Zap
} from "lucide-react";
import { TravelActions } from "@/components/travel/TravelActions";
import {
  tripBookings,
  tripBudget,
  tripDays,
  tripFunFacts,
  tripRestaurants,
  tripSources,
  tripSummary
} from "@/content/trip";

export const metadata: Metadata = {
  title: "Skåneresan 26–31 juli 2026",
  description: "Mobil och utskriftsvänlig reseplan för Österlen, Ystad och västra Skåne.",
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false
    }
  }
};

export default function TravelPage() {
  return (
    <main className="travel-page" id="main-content" lang="sv" tabIndex={-1}>
      <div className="travel-shell">
        <header className="travel-hero">
          <div className="travel-hero__topline">
            <span>SSK Roadtrip · privat länk</span>
            <TravelActions />
          </div>
          <div className="travel-hero__grid">
            <div>
              <p className="travel-kicker">Östkust till västkust</p>
              <h1>Skåne runt</h1>
              <p className="travel-hero__lead">
                Sex dagar med backar, hav, Greveholm, riktigt bra mat och plats för både spontanitet och vänner.
              </p>
            </div>
            <div className="travel-route-mark" aria-label="Resans sträckning">
              <span>Södertälje</span>
              <i aria-hidden="true" />
              <span>Österlen</span>
              <i aria-hidden="true" />
              <span>Västkusten</span>
            </div>
          </div>

          <dl className="travel-summary" aria-label="Resöversikt">
            <div>
              <dt><CalendarDays aria-hidden="true" size={18} /> Datum</dt>
              <dd>{tripSummary.dates}</dd>
            </div>
            <div>
              <dt><CircleCheckBig aria-hidden="true" size={18} /> Resenärer</dt>
              <dd>{tripSummary.travelers}</dd>
            </div>
            <div>
              <dt><MapPinned aria-hidden="true" size={18} /> Rutt</dt>
              <dd>{tripSummary.route}</dd>
            </div>
            <div>
              <dt><WalletCards aria-hidden="true" size={18} /> Budget</dt>
              <dd>{tripSummary.budget}</dd>
            </div>
          </dl>

          <div className="travel-next-action">
            <Zap aria-hidden="true" size={20} />
            <div>
              <span>Nästa steg</span>
              <strong>{tripSummary.nextAction}</strong>
            </div>
          </div>
        </header>

        <nav className="travel-day-nav" aria-label="Hoppa till resdag">
          {tripDays.map((day) => (
            <a href={`#${day.id}`} key={day.id}>
              <span>{day.date.split(" ")[0]}</span>
              {day.weekday.slice(0, 3)}
            </a>
          ))}
        </nav>

        <section className="travel-section" aria-labelledby="travel-days-title">
          <div className="travel-section-heading">
            <div>
              <p className="travel-kicker">Dag för dag</p>
              <h2 id="travel-days-title">Planen som håller även när tempot ändras</h2>
            </div>
            <p>Första dagen är öppen. Fäll ut resten när ni behöver dem – vid utskrift visas allt automatiskt.</p>
          </div>

          <div className="travel-days">
            {tripDays.map((day, index) => (
              <details className="travel-day" id={day.id} key={day.id} open={index === 0}>
                <summary>
                  <span className="travel-day__date">
                    <small>{day.weekday}</small>
                    <strong>{day.date}</strong>
                  </span>
                  <span className="travel-day__heading">
                    <strong>{day.title}</strong>
                    <small>{day.summary}</small>
                  </span>
                  <span className="travel-day__drive">
                    <Car aria-hidden="true" size={17} />
                    {day.distance}
                  </span>
                  <ChevronDown className="travel-day__chevron" aria-hidden="true" size={22} />
                </summary>

                <div className="travel-day__content">
                  <div className="travel-day__meta">
                    <span><Car aria-hidden="true" size={17} /> {day.driveTime}</span>
                    <a href={day.mapUrl} target="_blank" rel="noreferrer">
                      <MapPinned aria-hidden="true" size={17} /> Öppna dagens rutt
                      <ExternalLink aria-hidden="true" size={14} />
                    </a>
                  </div>

                  <ol className="travel-timeline">
                    {day.schedule.map((item) => (
                      <li key={`${day.id}-${item.time}-${item.title}`}>
                        <time>{item.time}</time>
                        <div>
                          <h3>{item.title}</h3>
                          <p>{item.description}</p>
                          {(item.duration || item.price || item.link) && (
                            <div className="travel-timeline__details">
                              {item.duration && <span>{item.duration}</span>}
                              {item.price && <span>{item.price}</span>}
                              {item.link && (
                                <a href={item.link} target="_blank" rel="noreferrer">
                                  {item.linkLabel ?? "Läs mer"} <ExternalLink aria-hidden="true" size={13} />
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>

                  <div className="travel-day__notes">
                    <article>
                      <Utensils aria-hidden="true" size={19} />
                      <div>
                        <h3>Matspår</h3>
                        <ul>{day.food.map((item) => <li key={item}>{item}</li>)}</ul>
                      </div>
                    </article>
                    <article>
                      <Zap aria-hidden="true" size={19} />
                      <div>
                        <h3>Laddning</h3>
                        <p>{day.charging}</p>
                      </div>
                    </article>
                    <article>
                      <CloudRain aria-hidden="true" size={19} />
                      <div>
                        <h3>Om vädret sviker</h3>
                        <p>{day.weatherFallback}</p>
                      </div>
                    </article>
                  </div>
                </div>
              </details>
            ))}
          </div>
        </section>

        <section className="travel-section" aria-labelledby="travel-booking-title">
          <div className="travel-section-heading">
            <div>
              <p className="travel-kicker">Boende</p>
              <h2 id="travel-booking-title">Boka de här två först</h2>
            </div>
            <p>Priser och ledighet är färskvara. Uppgifterna nedan kontrollerades {tripSummary.checkedAt}.</p>
          </div>
          <div className="travel-bookings">
            {tripBookings.map((booking) => (
              <article className="travel-booking-card" key={booking.name}>
                <div className="travel-booking-card__icon"><BedDouble aria-hidden="true" size={22} /></div>
                <div>
                  <span className="travel-status">{booking.status}</span>
                  <h3>{booking.name}</h3>
                  <p className="travel-booking-card__dates">{booking.dates}</p>
                  <p>{booking.description}</p>
                  <strong>{booking.price}</strong>
                  <p className="travel-booking-card__note">{booking.note}</p>
                  <a href={booking.href} target="_blank" rel="noreferrer">
                    {booking.hrefLabel} <ExternalLink aria-hidden="true" size={15} />
                  </a>
                  <small>Verifierat {booking.checkedAt}</small>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="travel-section travel-budget" aria-labelledby="travel-budget-title">
          <div className="travel-section-heading">
            <div>
              <p className="travel-kicker">Budget för er två</p>
              <h2 id="travel-budget-title">15 000 kr – med reserv kvar</h2>
            </div>
            <p>Transport och laddning är inte medräknade. Kompisarnas mat och deras del av boendet ligger utanför er total.</p>
          </div>
          <div className="travel-budget__grid">
            <div className="travel-budget__total">
              <span>Planerat tak</span>
              <strong>15 000 kr</strong>
              <p>Håll framför allt koll på stugans totalpris och dryck på restaurang.</p>
            </div>
            <dl>
              {tripBudget.map((item) => (
                <div key={item.label}>
                  <dt>{item.label}<small>{item.note}</small></dt>
                  <dd>{item.amount}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="travel-section" aria-labelledby="travel-food-title">
          <div className="travel-section-heading">
            <div>
              <p className="travel-kicker">Restauranglista</p>
              <h2 id="travel-food-title">Bra mat utan att varje måltid blir en sittning</h2>
            </div>
            <p>Boka Gästis, Gässlingen och Ruths. Övriga stopp kan hållas flexibla.</p>
          </div>
          <div className="travel-restaurants">
            {tripRestaurants.map((restaurant) => (
              <a href={restaurant.href} target="_blank" rel="noreferrer" key={restaurant.name}>
                <span>{restaurant.area}</span>
                <h3>{restaurant.name}</h3>
                <p>{restaurant.recommendation}</p>
                <small>{restaurant.priceLevel} <ExternalLink aria-hidden="true" size={13} /></small>
              </a>
            ))}
          </div>
        </section>

        <section className="travel-section travel-facts" aria-labelledby="travel-facts-title">
          <div className="travel-section-heading">
            <div>
              <p className="travel-kicker">Kul att veta</p>
              <h2 id="travel-facts-title">Fem saker att dra i bilen</h2>
            </div>
          </div>
          <ol>
            {tripFunFacts.map((fact, index) => (
              <li key={fact}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <p>{fact}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="travel-section travel-checklist" aria-labelledby="travel-checklist-title">
          <div className="travel-section-heading">
            <div>
              <p className="travel-kicker">Innan ni åker</p>
              <h2 id="travel-checklist-title">Den korta checklistan</h2>
            </div>
          </div>
          <ul>
            <li><CircleCheckBig aria-hidden="true" size={18} /> Boka Hotel Svea och Bunkeflostuga 61–63.</li>
            <li><CircleCheckBig aria-hidden="true" size={18} /> Boka lunch på Brösarps Gästis och middag på Ruths.</li>
            <li><CircleCheckBig aria-hidden="true" size={18} /> Boka AromaSpa för fyra när kompisarnas ankomst är bekräftad.</li>
            <li><CircleCheckBig aria-hidden="true" size={18} /> Packa vandringsskor, badkläder, solskydd, regnjacka och Typ 2-kabel.</li>
            <li><CircleCheckBig aria-hidden="true" size={18} /> Kontrollera väder, parkeringsläge och laddappar kvällen före varje naturdag.</li>
          </ul>
        </section>

        <footer className="travel-footer">
          <div>
            <Lightbulb aria-hidden="true" size={20} />
            <p><strong>Planen är en guide, inte ett tvång.</strong> Behåll stoppen i rätt ordning men kapa hellre ett extrastopp än en bra lunch eller en solnedgång.</p>
          </div>
          <details>
            <summary>Källor och bokningslänkar <ChevronDown aria-hidden="true" size={18} /></summary>
            <ul>
              {tripSources.map((source) => (
                <li key={source.href}>
                  <a href={source.href} target="_blank" rel="noreferrer">{source.label} <ExternalLink aria-hidden="true" size={13} /></a>
                </li>
              ))}
            </ul>
          </details>
          <p className="travel-footer__stamp"><Sparkles aria-hidden="true" size={15} /> Senast kontrollerad {tripSummary.checkedAt}</p>
        </footer>
      </div>
    </main>
  );
}
