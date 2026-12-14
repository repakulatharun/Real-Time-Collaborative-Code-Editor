import React, { useState, useEffect, useRef } from "react";
import MonacoEditor from '@monaco-editor/react';
import { userAtom } from "../atoms/userAtom";
import { useRecoilState } from "recoil";
import { AiOutlineLoading3Quarters } from "react-icons/ai";
import { socketAtom } from "../atoms/socketAtom";
import { useNavigate, useParams } from "react-router-dom";
import { connectedUsersAtom } from "../atoms/connectedUsersAtom";
import { IP_ADDRESS } from "../Globle";

// New interface for tracking code history
interface CodeHistoryEntry {
  id: string;
  timestamp: number;
  code: string;
  language: string;
  input: string;
  userId: string;
  userName: string;
  description: string;
}

const CodeEditor: React.FC = () => {
  const [code, setCode] = useState<any>("// Write your code here...");
  const [language, setLanguage] = useState("javascript");
  const [output, setOutput] = useState<string[]>([]);
  const [socket, setSocket] = useRecoilState<WebSocket | null>(socketAtom);
  const [isLoading, setIsLoading] = useState(false);
  const [currentButtonState, setCurrentButtonState] = useState("Submit Code");
  const [input, setInput] = useState<string>("");
  const [user, setUser] = useRecoilState(userAtom);
  const navigate = useNavigate();
  const [connectedUsers, setConnectedUsers] = useRecoilState<any[]>(connectedUsersAtom);
  const parms = useParams();

  // NEW: Playback feature state
  const [codeHistory, setCodeHistory] = useState<CodeHistoryEntry[]>([]);
  const [isPlaybackMode, setIsPlaybackMode] = useState(false);
  const [currentHistoryIndex, setCurrentHistoryIndex] = useState(-1);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1000); // milliseconds
  const autoPlayRef = useRef<NodeJS.Timeout | null>(null);

  // NEW: Function to add entry to history
  const addToHistory = (newCode: string, newLanguage: string, newInput: string, userId: string, userName: string, changeType: string) => {
    const historyEntry: CodeHistoryEntry = {
      id: Date.now().toString(),
      timestamp: Date.now(),
      code: newCode,
      language: newLanguage,
      input: newInput,
      userId: userId,
      userName: userName,
      description: `${changeType} by ${userName}`
    };

    setCodeHistory(prev => {
      const newHistory = [...prev, historyEntry];
      // Keep only last 100 entries to prevent memory issues
      return newHistory.slice(-100);
    });

    // Broadcast history to other users
    socket?.send(
      JSON.stringify({
        type: "historyUpdate",
        historyEntry: historyEntry,
        roomId: user.roomId
      })
    );
  };

  // NEW: Function to jump to specific history entry
  const jumpToHistoryEntry = (index: number) => {
    if (index >= 0 && index < codeHistory.length) {
      const entry = codeHistory[index];
      setCode(entry.code);
      setLanguage(entry.language);
      setInput(entry.input);
      setCurrentHistoryIndex(index);
      setIsPlaybackMode(true);
    }
  };

  // NEW: Function to exit playback mode
  const exitPlaybackMode = () => {
    setIsPlaybackMode(false);
    setCurrentHistoryIndex(-1);
    setIsAutoPlaying(false);
    if (autoPlayRef.current) {
      clearInterval(autoPlayRef.current);
    }
    
    // Request current state from server
    socket?.send(
      JSON.stringify({
        type: "requestForCurrentState",
        roomId: user.roomId
      })
    );
  };

  // NEW: Auto-play functionality
  const toggleAutoPlay = () => {
    if (isAutoPlaying) {
      setIsAutoPlaying(false);
      if (autoPlayRef.current) {
        clearInterval(autoPlayRef.current);
      }
    } else {
      setIsAutoPlaying(true);
      let currentIndex = currentHistoryIndex >= 0 ? currentHistoryIndex : 0;
      
      autoPlayRef.current = setInterval(() => {
        if (currentIndex < codeHistory.length - 1) {
          currentIndex++;
          jumpToHistoryEntry(currentIndex);
        } else {
          setIsAutoPlaying(false);
          if (autoPlayRef.current) {
            clearInterval(autoPlayRef.current);
          }
        }
      }, playbackSpeed);
    }
  };

  // NEW: Format timestamp for display
  const formatTimestamp = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString();
  };

  // WebSocket connection logic
  useEffect(() => {
    if (!socket) {
      navigate("/" + parms.roomId);
    } else {
      socket.send(
        JSON.stringify({
          type: "requestToGetUsers",
          userId: user.id
        })
      );

      socket.send(
        JSON.stringify({
          type: "requestForAllData",
        })
      );

      // NEW: Request history on connect
      socket.send(
        JSON.stringify({
          type: "requestForHistory",
          roomId: user.roomId
        })
      );

      socket.onclose = () => {
        console.log("Connection closed");
        setUser({
          id: "",
          name: "",
          roomId: "",
        });
        setSocket(null);
      };
    }
    return () => {
      socket?.close();
      if (autoPlayRef.current) {
        clearInterval(autoPlayRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!socket) {
      navigate("/" + parms.roomId);
    } else {
      socket.onmessage = (event) => {
        const data = JSON.parse(event.data);
        
        if (data.type === "users") {
          setConnectedUsers(data.users);
        }
        
        if (data.type === "code" && !isPlaybackMode) {
          setCode(data.code);
        }

        if (data.type === "input" && !isPlaybackMode) {
          setInput(data.input);
        }

        if (data.type === "language" && !isPlaybackMode) {
          setLanguage(data.language);
        }

        if (data.type === "submitBtnStatus") {
          setCurrentButtonState(data.value);
          setIsLoading(data.isLoading);
        }

        if (data.type === "output") {
          setOutput((prevOutput) => [...prevOutput, data.message]);
          handleButtonStatus("Submit Code", false);
        }

        if (data.type === "cursorPosition") {
          const updatedUsers = connectedUsers.map((user) => {
            if (user.id === data.userId) {
              return { ...user, cursorPosition: data.cursorPosition };
            }
            return user;
          });
          setConnectedUsers(updatedUsers);
        }

        if (data.type === "requestForAllData") {
          socket?.send(
            JSON.stringify({
              type: "allData",
              code: code,
              input: input,
              language: language,
              currentButtonState: currentButtonState,
              isLoading: isLoading,
              history: codeHistory, // NEW: Include history
              userId: data.userId
            })
          );
        }

        if (data.type === "allData") {
          setCode(data.code);
          setInput(data.input);
          setLanguage(data.language);
          setCurrentButtonState(data.currentButtonState);
          setIsLoading(data.isLoading);
          // NEW: Set history if available
          if (data.history) {
            setCodeHistory(data.history);
          }
        }

        // NEW: Handle history updates
        if (data.type === "historyUpdate") {
          setCodeHistory(prev => {
            const newHistory = [...prev, data.historyEntry];
            return newHistory.slice(-100);
          });
        }

        // NEW: Handle history request
        if (data.type === "requestForHistory") {
          socket?.send(
            JSON.stringify({
              type: "historyResponse",
              history: codeHistory,
              userId: data.userId,
              roomId: user.roomId
            })
          );
        }

        // NEW: Handle history response
        if (data.type === "historyResponse") {
          setCodeHistory(data.history || []);
        }

        // NEW: Handle current state request
        if (data.type === "requestForCurrentState") {
          socket?.send(
            JSON.stringify({
              type: "currentState",
              code: code,
              input: input,
              language: language,
              userId: data.userId,
              roomId: user.roomId
            })
          );
        }

        // NEW: Handle current state response
        if (data.type === "currentState" && !isPlaybackMode) {
          setCode(data.code);
          setInput(data.input);
          setLanguage(data.language);
        }
      };
    }
  }, [code, input, language, currentButtonState, isLoading, isPlaybackMode, codeHistory]);

  const handleSubmit = async () => {
    handleButtonStatus("Submitting...", true);
    const submission = {
      code,
      language,
      roomId: user.roomId,
      input
    };

    socket?.send(user?.id ? user.id : "");

    const res = await fetch(`http://${IP_ADDRESS}:3000/submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(submission),
    });

    handleButtonStatus("Compiling...", true);

    if (!res.ok) {
      setOutput((prevOutput) => [
        ...prevOutput,
        "Error submitting code. Please try again.",
      ]);
      handleButtonStatus("Submit Code", false);
    }
  };

  const handleInputChange = (e: any) => {
    if (isPlaybackMode) return; // Prevent changes during playback
    
    const newInput = e.target.value;
    setInput(newInput);
    socket?.send(
      JSON.stringify({
        type: "input",
        input: newInput,
        roomId: user.roomId
      })
    );

    // NEW: Add to history
    addToHistory(code, language, newInput, user.id, user.name, "Input changed");
  };

  const handleLanguageChange = (value: any) => {
    if (isPlaybackMode) return; // Prevent changes during playback
    
    setLanguage(value);
    socket?.send(
      JSON.stringify({
        type: "language",
        language: value,
        roomId: user.roomId
      })
    );

    // NEW: Add to history
    addToHistory(code, value, input, user.id, user.name, "Language changed");
  };

  const handleButtonStatus = (value: any, isLoading: any) => {
    setCurrentButtonState(value);
    setIsLoading(isLoading);
    socket?.send(
      JSON.stringify({
        type: "submitBtnStatus",
        value: value,
        isLoading: isLoading,
        roomId: user.roomId
      })
    );
  };

  const handleEditorDidMount = (editor: any, monaco: any) => {
    if (editor) {
      editor.onDidChangeModelContent((event: any) => {
        if (isPlaybackMode) return; // Prevent changes during playback
        
        const newCode = editor.getValue();
        setCode(newCode);
        socket?.send(
          JSON.stringify({
            type: "code",
            code: newCode,
            roomId: user.roomId
          })
        );

        // NEW: Add to history with debouncing
        const timeoutId = setTimeout(() => {
          addToHistory(newCode, language, input, user.id, user.name, "Code changed");
        }, 1000); // Wait 1 second after user stops typing

        return () => clearTimeout(timeoutId);
      });
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white px-4 pt-4">
      <div className="container mx-auto">
        {/* NEW: Playback Controls */}
        {codeHistory.length > 0 && (
          <div className="mb-4 p-4 bg-gray-800 rounded-lg border border-gray-700">
            <div className="flex flex-col lg:flex-row items-center justify-between space-y-4 lg:space-y-0">
              <div className="flex items-center space-x-4">
                <h3 className="text-lg font-bold text-blue-400">
                  {isPlaybackMode ? "Playback Mode" : "History Playback"}
                </h3>
                {isPlaybackMode && (
                  <span className="bg-blue-600 text-white px-2 py-1 rounded text-sm">
                    {currentHistoryIndex + 1} / {codeHistory.length}
                  </span>
                )}
              </div>
              
              <div className="flex items-center space-x-4">
                {/* History Dropdown */}
                <select
                  value={currentHistoryIndex}
                  onChange={(e) => jumpToHistoryEntry(parseInt(e.target.value))}
                  className="bg-gray-700 text-white px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={isAutoPlaying}
                >
                  <option value={-1}>Select Version</option>
                  {codeHistory.map((entry, index) => (
                    <option key={entry.id} value={index}>
                      {formatTimestamp(entry.timestamp)} - {entry.description}
                    </option>
                  ))}
                </select>

                {/* Playback Speed */}
                {isPlaybackMode && (
                  <select
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(parseInt(e.target.value))}
                    className="bg-gray-700 text-white px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    disabled={isAutoPlaying}
                  >
                    <option value={500}>2x Speed</option>
                    <option value={1000}>1x Speed</option>
                    <option value={2000}>0.5x Speed</option>
                  </select>
                )}

                {/* Control Buttons */}
                {isPlaybackMode ? (
                  <div className="flex space-x-2">
                    <button
                      onClick={toggleAutoPlay}
                      className={`px-4 py-2 rounded-lg transition-colors ${
                        isAutoPlaying
                          ? "bg-red-600 hover:bg-red-700"
                          : "bg-green-600 hover:bg-green-700"
                      }`}
                    >
                      {isAutoPlaying ? "Pause" : "Auto Play"}
                    </button>
                    <button
                      onClick={exitPlaybackMode}
                      className="bg-gray-600 hover:bg-gray-700 px-4 py-2 rounded-lg transition-colors"
                    >
                      Exit Playback
                    </button>
                  </div>
                ) : (
                  codeHistory.length > 0 && (
                    <button
                      onClick={() => jumpToHistoryEntry(codeHistory.length - 1)}
                      className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg transition-colors"
                    >
                      View History
                    </button>
                  )
                )}
              </div>
            </div>

            {/* NEW: History Slider */}
            {isPlaybackMode && (
              <div className="mt-4">
                <input
                  type="range"
                  min={0}
                  max={codeHistory.length - 1}
                  value={currentHistoryIndex}
                  onChange={(e) => jumpToHistoryEntry(parseInt(e.target.value))}
                  className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer slider"
                  disabled={isAutoPlaying}
                />
                <div className="flex justify-between text-sm text-gray-400 mt-2">
                  <span>Start</span>
                  {currentHistoryIndex >= 0 && (
                    <span className="text-blue-400">
                      {formatTimestamp(codeHistory[currentHistoryIndex].timestamp)} - 
                      {codeHistory[currentHistoryIndex].description}
                    </span>
                  )}
                  <span>Latest</span>
                </div>
              </div>
            )}

            {/* NEW: Playback Warning */}
            {isPlaybackMode && (
              <div className="mt-4 p-3 bg-yellow-800 bg-opacity-50 border border-yellow-600 rounded-lg">
                <p className="text-yellow-200 text-sm">
                  ⚠️ You're in playback mode. Code editing is disabled. Exit playback to resume editing.
                </p>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col lg:flex-row space-y-4 lg:space-y-0 lg:space-x-4">
          {/* Left Side: Code Editor */}
          <div className="w-full lg:w-3/4">
            <div className="flex justify-between mb-4 lg:px-3">
              <label className="text-white text-2xl lg:text-3xl">Code Together</label>
              <div className="flex gap-3">
                {/* Submit Button */}
                <div className="flex justify-center">
                  <button
                    onClick={handleSubmit}
                    className={`bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white px-3 lg:px-4 py-2 rounded-lg shadow-lg transition-transform duration-300 transform ${
                      isLoading || isPlaybackMode ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                    disabled={isLoading || isPlaybackMode}
                  >
                    <span className="flex items-center space-x-2">
                      {isLoading && <AiOutlineLoading3Quarters className="animate-spin" />}
                      <span>{currentButtonState}</span>
                    </span>
                  </button>
                </div>
                {/* Language Selector */}
                <select
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className={`bg-gray-800 h-10 text-white px-3 lg:px-4 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-lg transition duration-300 ${
                    isPlaybackMode ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                  disabled={isPlaybackMode}
                >
                  <option value="javascript">JavaScript</option>
                  <option value="python">Python</option>
                  <option value="cpp">C++</option>
                  <option value="java">Java</option>
                  <option value="rust">Rust</option>
                  <option value="go">Go</option>
                </select>
              </div>
            </div>

            {/* Code Editor */}
            <div className={`border border-gray-700 rounded-lg overflow-hidden shadow-lg ${
              isPlaybackMode ? 'opacity-75' : ''
            }`}>
              <MonacoEditor
                value={code}
                language={language}
                theme="vs-dark"
                className="lg:h-[90vh] h-[60vh]"
                onMount={handleEditorDidMount}
                options={{
                  readOnly: isPlaybackMode
                }}
              />
            </div>
          </div>

          {/* Right Side: Input and Output */}
          <div className="w-full lg:w-1/4 flex flex-col space-y-4">
            {/* User Connected and Invitation Code */}
            <div className="flex flex-col lg:flex-row justify-between space-y-4 lg:space-y-0 lg:space-x-4">
              {/* User Connected */}
              <div className="w-full lg:w-1/2">
                <h2 className="text-lg lg:text-xl font-bold text-gray-400">Users:</h2>
                <div className="bg-gray-800 text-green-400 p-4 rounded-lg mt-2 overflow-y-auto shadow-lg max-h-40 lg:max-h-60">
                  {connectedUsers.length > 0 ? (
                    connectedUsers.map((user: any, index: any) => (
                      <div key={index} className="flex items-center space-x-2">
                        <div className="bg-blue-500 text-white rounded-full w-8 h-8 flex items-center justify-center">
                          {user.name.charAt(0).toUpperCase()}
                        </div>
                        <pre className="whitespace-pre-wrap text-sm lg:text-base">{user.name}</pre>
                      </div>
                    ))
                  ) : (
                    <p className="text-gray-500">No user connected yet.</p>
                  )}
                </div>
              </div>
              {/* Invitation Code */}
              <div className="w-full lg:w-1/2">
                <h2 className="text-lg lg:text-xl font-bold text-gray-400">Invitation Code:</h2>
                <div className="bg-gray-800 text-green-400 p-4 rounded-lg mt-2 overflow-y-auto shadow-lg max-h-40 lg:max-h-60">
                  {user.roomId.length > 0 ? (
                    <pre className="whitespace-pre-wrap text-sm lg:text-base">{user.roomId}</pre>
                  ) : (
                    <p className="text-gray-500">No invitation code yet.</p>
                  )}
                </div>
              </div>
            </div>

            {/* Output Section */}
            <div className="flex-1 pb-8">
              <div className="flex justify-between px-2">
                <h2 className="text-lg lg:text-xl font-bold text-gray-400">Output:</h2>
                <button
                  onClick={() => setOutput([])}
                  className="text-red-500 hover:text-red-600"
                  disabled={isPlaybackMode}
                >
                  Clear
                </button>
              </div>

              <div className="bg-gray-800 text-green-400 p-4 max-h-[60vh] rounded-lg mt-2 h-full overflow-y-auto shadow-lg space-y-2 text-sm lg:text-base">
                {output.length > 0 ? (
                  output.map((line, index) => (
                    <pre key={index} className="whitespace-pre-wrap">{line}</pre>
                  ))
                ) : (
                  <p className="text-gray-500">No output yet. Submit your code to see results.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .slider::-webkit-slider-thumb {
          appearance: none;
          height: 20px;
          width: 20px;
          border-radius: 50%;
          background: #3b82f6;
          cursor: pointer;
          border: 2px solid #1f2937;
        }
        
        .slider::-moz-range-thumb {
          height: 20px;
          width: 20px;
          border-radius: 50%;
          background: #3b82f6;
          cursor: pointer;
          border: 2px solid #1f2937;
        }
      `}</style>
    </div>
  );
};

export default CodeEditor;