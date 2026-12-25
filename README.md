# ♥ dutch

👉 **Zagraj w przeglądarce:** [https://szym-lipinski.github.io/dutch/](https://szym-lipinski.github.io/dutch/)

Turowa przeglądarkowa gra karciana pamięci, taktyki i blefu (1 na 1 z botem lub **Multiplayer Online dla 2–4 graczy** na **Firebase Realtime Database**) w stylistyce projektu **icecream**. Projekt jest **open source** (licencja MIT) i działa bezpośrednio jako statyczna strona na **GitHub Pages** bez żadnego kroku budowania.

## 🌐 Multiplayer Online (2–4 graczy)

- **Prywatne pokoje na kod (4 znaki)** lub bezpośredni link zaproszenia (`?room=KOD`).
- **Poczekalnia hosta:** host wybiera liczbę kart (`4`, `5`, `6`, `8`), wariant zasad (*Klasyczny* lub *🔥 Chaos*) oraz format meczu (*1 rozdanie* lub *Do 50 pkt*) i uruchamia grę, gdy przy stole siedzi **od 2 do 4 graczy**.
- **Losowy gracz rozpoczynający:** na starcie każdego rozdania losowana jest osoba rozpoczynająca pierwszą turę, a kolejne ruchy biegną zgodnie z ruchem wskazówek zegara.
- **Pełna synchronizacja w czasie rzeczywistym:** równoczesny podgląd 2 wybranych kart na starcie, zrzucanie par na środek, animacje mocy Damy (`Q`) i Waleta (`J`) pomiędzy dowolnymi graczami przy stole, kolejka ostatnich tur po `DUTCH!`, wspólne okno końcowego zrzutu par oraz wbudowany **czat pokoju**.

### Konfiguracja własnego projektu Firebase (3 kroki)

1. W [Firebase Console](https://console.firebase.google.com/) utwórz nowy projekt (np. `dutch-card-game`), dodaj aplikację **Web (`</>`)** i skopiuj obiekt `firebaseConfig`.
2. W zakładce **Build → Realtime Database** kliknij **Create Database** i w zakładce **Rules** wklej zawartość pliku [`database.rules.json`](database.rules.json), a następnie kliknij **Publish**.
3. Wklej swój `firebaseConfig` na stałe do pliku [`src/firebase-config.js`](src/firebase-config.js) **albo** wklej go bezpośrednio w przeglądarce w oknie *Multiplayer → ⚙️ Baza Firebase*.

## 🎮 Zasady gry

1. W grze używana jest standardowa talia **52 kart** (bez dżokerów).
2. Celem rozdania jest zakończenie z **jak najmniejszą sumą punktów** na swoich zakrytych kartach.
3. Na starcie rundy każdy gracz wybiera **dowolne 2 swoje karty**, które chce odkryć i zapamiętać.
4. **Wartości kart i moce specjalne:**
   - **Król Czerwony (`K♥`, `K♦`)**: **0 pkt** (najlepsza karta w grze!)
   - **As (`A`)**: **1 pkt**
   - **Karty `2`–`10`**: wartość nominalna (**2–10 pkt**)
   - **Walet (`J`)**: **11 pkt** · *Moc przy każdym wyrzuceniu na środek:* **Zamiana w ciemno** dwóch zakrytych kart pomiędzy różnymi graczami
   - **Dama (`Q`)**: **12 pkt** · *Moc przy każdym wyrzuceniu na środek:* **Podgląd** jednej wybranej zakrytej karty na stole
   - **Król Czarny (`K♠`, `K♣`)**: **13 pkt**
5. **Przebieg rozgrywki:**
   - **Zrzucanie kart:** przeciągnij swoją pasującą zakrytą kartę na środek stołu! Po udanym zrzucie pozostałe karty automatycznie się środkują; pomyłka oznacza **+1 zakrytą kartę karną**.
   - **Dobieranie i trzymanie w ręku:** kliknij talię lub stos odrzuconych, aby podnieść kartę do ręki, a następnie kliknij lub przeciągnij ją na wybraną swoją kartę, by wymienić.
   - **Zawołanie `DUTCH!`:** daje wszystkim pozostałym graczom **po jednej ostatniej turze** oraz krótką chwilę na zrzut ostatnich par! W trybie *Klasycznym* Twoje karty są chronione przed Waletem; w wariancie **🔥 Chaos** Walet działa nawet po zawołaniu `DUTCH!`.

## 🤖 Sztuczna inteligencja bota (tryb 1 na 1)

Bot gra w 100% uczciwie (nigdy nie czyta nieodkrytych kart z pamięci silnika) i na wyższych poziomach wykorzystuje kombinacje zrzutu po własnym ruchu, liczenie kart, łańcuchy mocy `Q` / `J` oraz śledzenie ruchów gracza.

## 🚀 Uruchomienie lokalne

```bash
python3 -m http.server 8090
```

Następnie otwórz `http://localhost:8090` w przeglądarce.

## 📄 Licencja

Ten projekt jest udostępniany na licencji [MIT](LICENSE).
