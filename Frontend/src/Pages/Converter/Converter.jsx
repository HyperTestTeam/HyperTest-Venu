
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Converter.css";

const tabs = ["Converter", "Text Replacer", "Amazon Tag", "URL Replacer"];

export default function Converter() {
    const navigate = useNavigate();

    const [activeTab, setActiveTab] = useState("Converter");
    const [input, setInput] = useState("");
    const [output, setOutput] = useState("");

    const [searchText, setSearchText] = useState("");
    const [replaceText, setReplaceText] = useState("");
    const [amazonTag, setAmazonTag] = useState("");
    const [oldUrl, setOldUrl] = useState("");
    const [newUrl, setNewUrl] = useState("");

    const [message, setMessage] = useState("");

    const clearAll = () => {
        setInput("");
        setOutput("");
        setMessage("");
        setSearchText("");
        setReplaceText("");
        setAmazonTag("");
        setOldUrl("");
        setNewUrl("");
    };

    const convertLinks = () => {
        const links = input
            .split(/\s+/)
            .map((link) => link.trim())
            .filter(Boolean);

        if (links.length === 0) {
            setMessage("Please enter at least one link.");
            return;
        }

        const validLinks = [];
        let invalidCount = 0;

        links.forEach((link) => {
            try {
                const url = new URL(link);

                if (url.protocol === "http:" || url.protocol === "https:") {
                    validLinks.push(link);
                } else {
                    invalidCount++;
                }
            } catch {
                invalidCount++;
            }
        });

        setOutput(validLinks.join("\n"));

        setMessage(
            `${validLinks.length} valid link(s) converted. ${invalidCount} invalid link(s) skipped.`
        );
    };

    const convertText = () => {
        if (!searchText) {
            setMessage("Please enter the text you want to replace.");
            return;
        }

        if (!input.trim()) {
            setMessage("Please enter your input text.");
            return;
        }

        const escapedText = searchText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const regex = new RegExp(escapedText, "g");

        setOutput(input.replace(regex, replaceText));
        setMessage("Text replacement completed.");
    };

    const addAmazonTag = () => {
        if (!amazonTag.trim()) {
            setMessage("Please enter your Amazon affiliate tag.");
            return;
        }

        if (!input.trim()) {
            setMessage("Please enter Amazon links.");
            return;
        }

        const links = input.split(/\s+/).filter(Boolean);

        const converted = links.map((link) => {
            try {
                const url = new URL(link);

                if (
                    url.hostname.includes("amazon.") ||
                    url.hostname.includes("amzn.")
                ) {
                    url.searchParams.set("tag", amazonTag.trim());
                    return url.toString();
                }

                return link;
            } catch {
                return link;
            }
        });

        setOutput(converted.join("\n"));
        setMessage("Amazon tag conversion completed for supported links.");
    };

    const replaceUrls = () => {
        if (!oldUrl.trim()) {
            setMessage("Please enter the URL you want to replace.");
            return;
        }

        if (!input.trim()) {
            setMessage("Please enter your input links.");
            return;
        }

        setOutput(input.split(oldUrl).join(newUrl));
        setMessage("URL replacement completed.");
    };

    const handleConvert = () => {
        setMessage("");

        if (activeTab === "Converter") {
            convertLinks();
        } else if (activeTab === "Text Replacer") {
            convertText();
        } else if (activeTab === "Amazon Tag") {
            addAmazonTag();
        } else if (activeTab === "URL Replacer") {
            replaceUrls();
        }
    };

    const copyOutput = async () => {
        if (!output.trim()) {
            setMessage("There is no converted content to copy.");
            return;
        }

        try {
            await navigator.clipboard.writeText(output);
            setMessage("Copied successfully!");
        } catch {
            setMessage("Unable to copy. Please select and copy the text manually.");
        }
    };

    const shareOutput = async () => {
        if (!output.trim()) {
            setMessage("Please convert your links before sharing.");
            return;
        }

        if (navigator.share) {
            try {
                await navigator.share({
                    title: "Converted Links",
                    text: output
                });

                setMessage("Share window opened.");
            } catch (error) {
                if (error.name !== "AbortError") {
                    setMessage("Unable to share the content.");
                }
            }
        } else {
            await copyOutput();
        }
    };

    const postOutput = async () => {
        if (!output.trim()) {
            setMessage("Please convert your links before posting.");
            return;
        }

        try {
            await navigator.clipboard.writeText(output);
            window.open("https://web.telegram.org/", "_blank", "noopener,noreferrer");
            setMessage("Links copied. Paste them into Telegram.");
        } catch {
            setMessage("Unable to copy the links.");
        }
    };

    const scheduleOutput = () => {
        if (!output.trim()) {
            setMessage("Please convert your links before scheduling.");
            return;
        }

        setMessage("Scheduling integration is not connected yet.");
    };

    const handleImageUpload = (event) => {
        const file = event.target.files?.[0];

        if (!file) return;

        setMessage(`Image selected: ${file.name}`);
    };

    return (
        <div className="converter-page">

            {/* HEADER */}
            <div className="converter-header">
                <button
                    type="button"
                    className="converter-back"
                    onClick={() => navigate(-1)}
                    aria-label="Go back"
                >
                    ←
                </button>

                <h2>Make Links</h2>
            </div>

            {/* TABS */}
            <div className="converter-tabs">
                {tabs.map((tab) => (
                    <button
                        type="button"
                        key={tab}
                        className={`converter-tab ${
                            activeTab === tab ? "active" : ""
                        }`}
                        onClick={() => {
                            setActiveTab(tab);
                            setMessage("");
                        }}
                    >
                        {tab}
                    </button>
                ))}
            </div>

            {/* MAIN WORKSPACE */}
            <div className="converter-workspace">

                <div className="converter-grid">

                    {/* INPUT PANEL */}
                    <div className="converter-panel">

                        <div className="converter-panel-heading">
                            <h3>
                                <span className="heading-icon">➜</span>
                                Input Links
                            </h3>

                            <label className="add-image">
                                <span>▧</span>
                                Add Image

                                <input
                                    type="file"
                                    accept="image/*"
                                    onChange={handleImageUpload}
                                />
                            </label>
                        </div>

                        <textarea
                            className="converter-textarea"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="Enter links starting with http:// or https://"
                        />

                        {/* TAB SETTINGS */}
                        {activeTab === "Text Replacer" && (
                            <div className="converter-extra-fields">
                                <input
                                    type="text"
                                    placeholder="Find text"
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                />

                                <input
                                    type="text"
                                    placeholder="Replace with"
                                    value={replaceText}
                                    onChange={(e) => setReplaceText(e.target.value)}
                                />
                            </div>
                        )}

                        {activeTab === "Amazon Tag" && (
                            <div className="converter-extra-fields">
                                <input
                                    type="text"
                                    placeholder="Enter Amazon affiliate tag"
                                    value={amazonTag}
                                    onChange={(e) => setAmazonTag(e.target.value)}
                                />
                            </div>
                        )}

                        {activeTab === "URL Replacer" && (
                            <div className="converter-extra-fields">
                                <input
                                    type="text"
                                    placeholder="Old URL"
                                    value={oldUrl}
                                    onChange={(e) => setOldUrl(e.target.value)}
                                />

                                <input
                                    type="text"
                                    placeholder="New URL"
                                    value={newUrl}
                                    onChange={(e) => setNewUrl(e.target.value)}
                                />
                            </div>
                        )}

                        {/* INPUT BUTTONS */}
                        <div className="converter-input-actions">

                            <button
                                type="button"
                                className="clear-button"
                                onClick={clearAll}
                            >
                                <span>▤</span>
                                Clear
                            </button>

                            <button
                                type="button"
                                className="bitly-button"
                                onClick={() =>
                                    setMessage("Bitly API integration is not connected yet.")
                                }
                            >
                                <span>➜</span>
                                Bitly Convert
                            </button>

                            <button
                                type="button"
                                className="convert-button"
                                onClick={handleConvert}
                            >
                                <span>⟳</span>
                                Convert
                            </button>

                        </div>

                    </div>

                    {/* OUTPUT PANEL */}
                    <div className="converter-panel">

                        <div className="converter-panel-heading output-heading">

                            <h3>
                                <span className="success-icon">✓</span>
                                Converted Links
                            </h3>

                            <a
                                href="https://web.telegram.org/"
                                target="_blank"
                                rel="noreferrer"
                                className="telegram-help"
                            >
                                <span className="youtube-icon">▶</span>

                                <span>
                                    How to use
                                    <br />
                                    Telegram Bot
                                </span>

                                <span className="external-icon">↗</span>
                            </a>

                        </div>

                        <textarea
                            className="converter-textarea output-textarea"
                            value={output}
                            onChange={(e) => setOutput(e.target.value)}
                            placeholder="Converted Links"
                            readOnly={false}
                        />

                        {/* OUTPUT BUTTONS */}
                        <div className="converter-output-actions">

                            <button
                                type="button"
                                className="copy-button"
                                onClick={copyOutput}
                            >
                                <span>▢</span>
                                Copy
                            </button>

                            <button
                                type="button"
                                className="post-button"
                                onClick={postOutput}
                            >
                                <span>➤</span>
                                Post
                            </button>

                            <button
                                type="button"
                                className="share-button"
                                onClick={shareOutput}
                            >
                                <svg
                                    width="18"
                                    height="18"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                >
                                    <circle cx="18" cy="5" r="3" />
                                    <circle cx="6" cy="12" r="3" />
                                    <circle cx="18" cy="19" r="3" />
                                    <path d="m8.7 10.7 6.6-4.4" />
                                    <path d="m8.7 13.3 6.6 4.4" />
                                </svg>

                                Share
                            </button>

                            <button
                                type="button"
                                className="schedule-button"
                                onClick={scheduleOutput}
                            >
                                <span>▦</span>
                                Schedule
                            </button>

                        </div>

                    </div>

                </div>

                {message && (
                    <p className="converter-message" role="status">
                        {message}
                    </p>
                )}

            </div>
        </div>
    );
}
