"use client";

import { useEffect, useState } from "react";
import { getTimeOfDay } from "../context/getTimeOfDay";


type Weather = {
    temperature: number;
    weatherCode: number;
};

function describeWeather(code: number): string {
    if (code === 1) return "晴れ";
    if (code === 3) return "くもり";
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "雨";
    if ([71, 73, 75, 77, 85, 86].includes(code)) return "雪";
    return "不明";
}

type AreaResult = {
    category: string;
    name?: string;
};

export type DriveContext = {
    areaName: string;
    areaCategory: string;
    timeOfDay: string;
    weather: string;
    temperature: number;
};

type LocationButtonProps = {
    onContextChange: (context: DriveContext | null) => void;
};

export default function LocationButton({ onContextChange }: LocationButtonProps) {
    const [message, setMessage] = useState("");
    const [weather, setWeather] = useState<Weather | null>(null);
    const [weatherMessage, setWeatherMessage] = useState("");
    const [areaResult, setAreaResult] = useState<AreaResult | null>(null);
    const [areaMessage, setAreaMessage] = useState("");

    function getCurrentLocation() {
        // 位置情報、エリア、天気は外部サービスに依存しないモック値を使用する。
        setMessage("");
        setAreaMessage("");
        setWeatherMessage("");
        setAreaResult({ category: "市街地", name: "渋谷区" });
        setWeather({ temperature: 22, weatherCode: 1 });
    }

    // プリレンダリング中に現在時刻を評価しないよう、マウント後に取得する
    const [currentTime, setCurrentTime] = useState<Date | null>(null);
    useEffect(() => {
        setCurrentTime(new Date());
    }, []);
    const timeOfDay = currentTime ? getTimeOfDay(currentTime) : "";

    useEffect(() => {
        if (!weather || !areaResult || !currentTime) {
            onContextChange(null);
            return;
        }

        onContextChange({
            areaName: areaResult.name ?? areaResult.category,
            areaCategory: areaResult.category,
            timeOfDay,
            weather: describeWeather(weather.weatherCode),
            temperature: weather.temperature,
        });
    }, [areaResult, currentTime, onContextChange, timeOfDay, weather]);

    return (
        <>
            <section>
                <button type="button" onClick={getCurrentLocation}>
                    現在地を取得ボタン
                </button>

                <p role="status">{message}</p>

                {areaMessage && <p role="status">{areaMessage}</p>}
                {areaResult && (
                    <section aria-label="現在地のエリア判定">
                        <h2>現在地のエリア</h2>
                        <p>{areaResult.category}</p>
                        {areaResult.name && <p>{areaResult.name}</p>}
                    </section>
                )}

                {weatherMessage && <p role="status">{weatherMessage}</p>}
                {weather && (
                    <section aria-label="現在の天気">
                        <h2>現在の天気</h2>
                        <p>気温: {weather.temperature}°C</p>
                        <p>天気: {describeWeather(weather.weatherCode)}</p>
                    </section>
                )}
            </section>


            {currentTime && (
                <p>
                    時間帯: {timeOfDay}
                </p>
            )}
        </>
    );
}
