// Reference only — exported from Figma Make (https://www.figma.com/make/7jXdkWiOchf7Nkw0DvVZuy).
// This is React DOM + Tailwind, NOT React Native. Do not import/build this directly into the
// Expo app — use it as the exact source of truth for colors, spacing, radii, and layout when
// building the equivalent RN screen (matches mobile/design-reference/screenshots/coffee-prefs.png).

import { useState } from 'react';
import { ChevronLeft, ChevronDown } from 'lucide-react';
import svgPaths from '../imports/CoffeeDrinkRecommender/svg-0dmdquruxv';

type CoffeeType = 'coffee' | 'shop';
type Temperature = 'iced' | 'hot';

function Battery() {
  return (
    <div className="absolute contents right-[24.67px] top-[17.33px]" data-name="Battery">
      <div className="absolute h-[11.333px] right-[27px] top-[17.33px] w-[22px]" data-name="Rectangle">
        <svg className="absolute block inset-0 size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 22 11.3333">
          <path d={svgPaths.p7e6b880} id="Rectangle" opacity="0.35" stroke="var(--stroke-0, black)" />
        </svg>
      </div>
      <div className="absolute h-[4px] right-[24.67px] top-[21px] w-[1.328px]" data-name="Combined Shape">
        <svg className="absolute block inset-0 size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 1.32804 4">
          <path d={svgPaths.p32d253c0} fill="var(--fill-0, black)" id="Combined Shape" opacity="0.4" />
        </svg>
      </div>
      <div className="absolute h-[7.333px] right-[29px] top-[19.33px] w-[18px]" data-name="Rectangle">
        <svg className="absolute block inset-0 size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 18 7.33333">
          <path d={svgPaths.p3544af00} fill="var(--fill-0, black)" id="Rectangle" />
        </svg>
      </div>
    </div>
  );
}

function RightSide() {
  return (
    <div className="absolute contents right-[24.67px] top-[17.33px]" data-name="Right Side">
      <Battery />
      <div className="absolute h-[10.966px] right-[54.03px] top-[17.33px] w-[15.272px]" data-name="Wifi">
        <svg className="absolute block inset-0 size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 15.2725 10.966">
          <path d={svgPaths.p3d78f640} fill="var(--fill-0, black)" id="Wifi" />
        </svg>
      </div>
      <div className="absolute h-[10.667px] right-[74.33px] top-[17.67px] w-[17px]" data-name="Mobile Signal">
        <svg className="absolute block inset-0 size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 17 10.667">
          <path d={svgPaths.p26d17600} fill="var(--fill-0, black)" id="Mobile Signal" />
        </svg>
      </div>
    </div>
  );
}

function Time() {
  return (
    <div className="absolute h-[21px] left-[12px] top-[12px] w-[52px]" data-name="Time">
      <svg className="absolute block inset-0 size-full" fill="none" preserveAspectRatio="none" viewBox="0 0 52 21">
        <g id="Time">
          <g id="9:41">
            <path d={svgPaths.p2b8d6300} fill="var(--fill-0, #242424)" />
            <path d={svgPaths.p23f4f800} fill="var(--fill-0, #242424)" />
            <path d={svgPaths.p2c24a7c0} fill="var(--fill-0, #242424)" />
            <path d={svgPaths.p823e200} fill="var(--fill-0, #242424)" />
          </g>
        </g>
      </svg>
    </div>
  );
}

function LeftSide() {
  return (
    <div className="absolute contents left-[12px] top-[12px]" data-name="Left Side">
      <Time />
    </div>
  );
}

export default function App() {
  const [coffeeType, setCoffeeType] = useState<CoffeeType>('coffee');
  const [temperature, setTemperature] = useState<Temperature>('iced');
  const [strength, setStrength] = useState(0);
  const [roast, setRoast] = useState('');
  const [milk, setMilk] = useState('');
  const [syrup, setSyrup] = useState('');
  const [isRoastOpen, setIsRoastOpen] = useState(false);
  const [isMilkOpen, setIsMilkOpen] = useState(false);
  const [isSyrupOpen, setIsSyrupOpen] = useState(false);

  const roastOptions = ['Light', 'Medium', 'Medium/Dark', 'Dark'];
  const milkOptions = ['Regular', 'Almond', 'Soy', 'Oat'];
  const syrupOptions = ['None', 'Vanilla', 'Caramel', 'Lavender'];

  const handleSubmit = () => {
    console.log({ coffeeType, temperature, strength, roast, milk, syrup });
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-100">
      <div className="w-[375px] h-[812px] bg-[#f9f9f9] flex flex-col relative overflow-hidden">
        {/* Status Bar - Original from Figma */}
        <div className="h-[44px] relative overflow-clip shrink-0" data-name="Iphone">
          <RightSide />
          <LeftSide />
        </div>

        {/* Header */}
        <div className="px-6 py-4 flex items-center shrink-0">
          <button className="p-2 -ml-2 hover:bg-black/5 rounded-lg transition-colors">
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="flex-1 text-center font-semibold text-lg -ml-10">Recommendation</h1>
        </div>

        {/* Main Content */}
        <div className="flex-1 px-6 pb-6 overflow-auto">
        <div className="max-w-md mx-auto space-y-6">

          {/* Coffee Type Toggle */}
          <div>
            <div className="bg-[#ededed] p-1 rounded-xl flex gap-1">
              <button
                onClick={() => setCoffeeType('coffee')}
                className={`flex-1 py-2 px-6 rounded-lg font-semibold text-sm transition-all ${
                  coffeeType === 'coffee'
                    ? 'bg-[#c67c4e] text-white shadow-sm'
                    : 'bg-transparent text-[#242424]'
                }`}
              >
                Coffee
              </button>
              <button
                onClick={() => setCoffeeType('shop')}
                className={`flex-1 py-2 px-6 rounded-lg font-semibold text-sm transition-all ${
                  coffeeType === 'shop'
                    ? 'bg-[#c67c4e] text-white shadow-sm'
                    : 'bg-transparent text-[#242424]'
                }`}
              >
                Shop
              </button>
            </div>
          </div>

          {/* Coffee Strength */}
          <div className="space-y-3">
            <h2 className="font-semibold text-lg text-[#242424]">Coffee Strength</h2>
            <div className="bg-white p-4 rounded-xl shadow-sm">
              <div className="flex items-center gap-4">
                <span className="text-sm text-gray-500 font-medium">X</span>
                <div className="flex-1 relative">
                  <input
                    type="range"
                    min="0"
                    max="4"
                    value={strength}
                    onChange={(e) => setStrength(Number(e.target.value))}
                    className="w-full h-1.5 bg-gray-200 rounded-full appearance-none cursor-pointer slider"
                    style={{
                      background: `linear-gradient(to right, #c67c4e 0%, #c67c4e ${(strength / 4) * 100}%, #e5e5e5 ${(strength / 4) * 100}%, #e5e5e5 100%)`
                    }}
                  />
                  <div className="absolute -top-1 left-0 right-0 flex justify-between pointer-events-none">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className={`w-1 h-1 rounded-full transition-colors ${
                          i <= strength ? 'bg-[#c67c4e]' : 'bg-gray-300'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <span className="text-sm text-gray-500 font-medium">XX</span>
              </div>
            </div>
          </div>

          {/* Temperature Toggle */}
          <div className="space-y-3">
            <h2 className="font-semibold text-lg text-[#242424]">Temp</h2>
            <div className="bg-[#ededed] p-1 rounded-xl flex gap-1">
              <button
                onClick={() => setTemperature('iced')}
                className={`flex-1 py-2 px-6 rounded-lg font-semibold text-sm transition-all ${
                  temperature === 'iced'
                    ? 'bg-[#dbbfad] text-white shadow-sm'
                    : 'bg-transparent text-[#242424]'
                }`}
              >
                Iced
              </button>
              <button
                onClick={() => setTemperature('hot')}
                className={`flex-1 py-2 px-6 rounded-lg font-semibold text-sm transition-all ${
                  temperature === 'hot'
                    ? 'bg-[#dbbfad] text-white shadow-sm'
                    : 'bg-transparent text-[#242424]'
                }`}
              >
                Hot
              </button>
            </div>
          </div>

          {/* Syrup Dropdown */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-[#333]">Syrup</label>
            <div className="relative">
              <button
                onClick={() => {
                  setIsSyrupOpen(!isSyrupOpen);
                  setIsRoastOpen(false);
                  setIsMilkOpen(false);
                }}
                className="w-full bg-white rounded-lg px-4 py-3 text-left flex items-center justify-between shadow-sm hover:shadow transition-shadow"
              >
                <span className={syrup ? 'text-[#333]' : 'text-[#666]'}>
                  {syrup || 'Select Syrup'}
                </span>
                <ChevronDown className={`w-4 h-4 transition-transform ${isSyrupOpen ? 'rotate-180' : ''}`} />
              </button>
              {isSyrupOpen && (
                <div className="absolute top-full mt-1 w-full bg-white rounded-lg shadow-lg overflow-hidden z-10 border border-gray-100">
                  {syrupOptions.map((option) => (
                    <button
                      key={option}
                      onClick={() => {
                        setSyrup(option);
                        setIsSyrupOpen(false);
                      }}
                      className="w-full px-4 py-3 text-left hover:bg-gray-50 transition-colors text-[#333] text-sm"
                    >
                      {option}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Milk Dropdown */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-[#333]">Milk</label>
            <div className="relative">
              <button
                onClick={() => {
                  setIsMilkOpen(!isMilkOpen);
                  setIsRoastOpen(false);
                  setIsSyrupOpen(false);
                }}
                className="w-full bg-white rounded-lg px-4 py-3 text-left flex items-center justify-between shadow-sm hover:shadow transition-shadow"
              >
                <span className={milk ? 'text-[#333]' : 'text-[#666]'}>
                  {milk || 'Select Milk'}
                </span>
                <ChevronDown className={`w-4 h-4 transition-transform ${isMilkOpen ? 'rotate-180' : ''}`} />
              </button>
              {isMilkOpen && (
                <div className="absolute top-full mt-1 w-full bg-white rounded-lg shadow-lg overflow-hidden z-10 border border-gray-100">
                  {milkOptions.map((option) => (
                    <button
                      key={option}
                      onClick={() => {
                        setMilk(option);
                        setIsMilkOpen(false);
                      }}
                      className="w-full px-4 py-3 text-left hover:bg-gray-50 transition-colors text-[#333] text-sm"
                    >
                      {option}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Roast Dropdown */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-[#333]">Roast</label>
            <div className="relative">
              <button
                onClick={() => {
                  setIsRoastOpen(!isRoastOpen);
                  setIsMilkOpen(false);
                  setIsSyrupOpen(false);
                }}
                className="w-full bg-white rounded-lg px-4 py-3 text-left flex items-center justify-between shadow-sm hover:shadow transition-shadow"
              >
                <span className={roast ? 'text-[#333]' : 'text-[#666]'}>
                  {roast || 'Select Roast Type'}
                </span>
                <ChevronDown className={`w-4 h-4 transition-transform ${isRoastOpen ? 'rotate-180' : ''}`} />
              </button>
              {isRoastOpen && (
                <div className="absolute top-full mt-1 w-full bg-white rounded-lg shadow-lg overflow-hidden z-10 border border-gray-100">
                  {roastOptions.map((option) => (
                    <button
                      key={option}
                      onClick={() => {
                        setRoast(option);
                        setIsRoastOpen(false);
                      }}
                      className="w-full px-4 py-3 text-left hover:bg-gray-50 transition-colors text-[#333] text-sm"
                    >
                      {option}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        </div>

        {/* Submit Button */}
        <div className="bg-white px-6 pt-4 pb-8 shrink-0 border-t border-gray-100">
          <button
            onClick={handleSubmit}
            className="w-full bg-[#c67c4e] text-white font-semibold py-4 rounded-2xl hover:bg-[#b36d42] transition-colors shadow-sm active:scale-[0.98]"
          >
            Submit
          </button>
        </div>

        {/* Home Indicator */}
        <div className="h-8 flex items-center justify-center shrink-0">
          <div className="w-32 h-1 bg-[#242424] rounded-full" />
        </div>
      </div>
    </div>
  );
}
