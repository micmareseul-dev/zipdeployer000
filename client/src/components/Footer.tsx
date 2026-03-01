export function Footer() {
  return (
    <footer className="w-full bg-black/95 py-4 px-4">
      <div className="flex justify-between items-start gap-4">
        <div className="max-w-md ml-4">
          <div className="border border-white/10 rounded-lg bg-gradient-to-b from-white/5 to-black/50 p-4 backdrop-blur-sm">
            <p className="text-gray-300 font-medium text-xs mb-2">Юридическая информация</p>
            <div className="space-y-1">
              <p className="text-gray-500 text-xs">
                ООО «Название компании»
              </p>
              <p className="text-gray-500 text-xs">
                ИНН: 0000000000 / ОГРН: 0000000000000
              </p>
              <p className="text-gray-500 text-xs">
                Адрес: г. Москва, ул. Примерная, д. 1
              </p>
            </div>
            <div className="mt-3 pt-2 border-t border-white/5">
              <p className="text-gray-300 font-medium text-xs mb-1">СМИ</p>
              <p className="text-gray-500 text-xs">
                Свидетельство о регистрации СМИ: Эл № ФС00-00000
              </p>
              <p className="text-gray-500 text-xs">
                Выдано Роскомнадзором 01.01.2024
              </p>
            </div>
          </div>
        </div>

        <div className="max-w-md mr-4">
          <div className="relative border border-white/10 rounded-lg bg-gradient-to-b from-white/5 to-black/50 p-4 backdrop-blur-sm">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gray-700 text-white font-bold text-sm px-3 py-1 rounded-full">
              18+
            </div>
            
            <div className="mt-2 text-center space-y-1">
              <p className="text-gray-400 text-xs leading-relaxed">
                Сайт содержит информацию об азартных играх и ставках на спорт.
              </p>
              <p className="text-gray-500 text-xs">
                Доступ только для лиц старше 18 лет.
              </p>
              <p className="text-gray-500 text-xs">
                Чрезмерное увлечение азартными играми может вызвать зависимость.
              </p>
              <p className="text-gray-300 font-medium text-xs mt-2">
                Играйте ответственно.
              </p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
